// ثابت‌ها و توابع خالص استخراج‌شده از ReportFormDesign.tsx
// (برای کاهش حجم فایل اصلی و تفکیک منطق دادهٔ بدون UI)
import { ReportFieldSchema, ReportTabSchema } from '../../services/reportDefinitions';

export const blankField = (): ReportFieldSchema => ({
  id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  key: '',
  label: '',
  type: 'text',
  width: 2,
  required: false,
});

export const getNextFieldLabel = (fields: ReportFieldSchema[]): string => {
  const nums = fields
    .map(f => (f.label || '').match(/^فیلد جدید\s*(\d+)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map(m => parseInt(m[1], 10));
  const max = nums.length ? Math.max(...nums) : 0;
  return `فیلد جدید ${max + 1}`;
};

export const blankTab = (): ReportTabSchema => ({
  id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
  label: 'تب جدید',
  color: '#800020',
  icon: 'clipboard',
});

export const COLOR_SWATCHES = ['#800020', '#4b5563', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0ea5e9', '#14b8a6', '#f59e0b', '#e11d48'];

export const toSqlColumnName = (input: string) =>
  String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

export const toSqlTableName = (slug: string) => {
  const base = toSqlColumnName(slug.replace(/-/g, '_'));
  return `report_${base || 'new_form'}`;
};

export const mapFieldTypeToSql = (type: ReportFieldSchema['type']) => {
  if (type === 'number') return 'numeric';
  if (type === 'checkbox') return 'boolean default false';
  if (type === 'matrix' || type === 'repeatable_list' || type === 'time_pair' || type === 'attendance' || type === 'multi_select') {
    return "jsonb not null default '{}'::jsonb";
  }
  return 'text';
};

/** ساعات تولید در گزارش شیفت */
export const PRODUCTION_TIMES = ['07:30', '08:30', '09:30', '10:30', '11:30', '12:30', '01:30', '02:30', '03:30', '04:30', '05:30', '06:30'];

/** قالب فرم گزارش شیفت – ۹ تب مطابق منوی گزارش شیفت، با تمام فیلدهای فرم ثبت گزارش شیفت */
export const SHIFT_LIKE_PRESET: ReportFieldSchema[] = [
  // ───────────────────────── تب ۱: اطلاعات شیفت ─────────────────────────
  { id: 'p1', key: 'shift_name', label: 'شیفت', type: 'select', optionsTable: 'shifts', required: true, sectionId: 'اطلاعات پایه', tabId: 'tab-1' },
  { id: 'p2', key: 'shift_type', label: 'نوبت کاری', type: 'select', optionsTable: 'shift_types', required: true, sectionId: 'اطلاعات پایه', tabId: 'tab-1' },
  { id: 'p3', key: 'report_date', label: 'تاریخ', type: 'date', required: true, sectionId: 'اطلاعات پایه', tabId: 'tab-1' },
  { id: 'p4', key: 'shift_duration', label: 'مدت شیفت', type: 'time', required: true, sectionId: 'اطلاعات پایه', tabId: 'tab-1', defaultValue: '12:00' },
  { id: 'p5', key: 'weekday', label: 'روز هفته', type: 'text', sectionId: 'اطلاعات پایه', tabId: 'tab-1', readOnly: true },
  { id: 'p6', key: 'supervisor_name', label: 'ثبت کننده گزارش', type: 'text', required: true, sectionId: 'اطلاعات پایه', tabId: 'tab-1', readOnly: true },
  { id: 'p7', key: 'personnel_attendance', label: 'وضعیت حضور و غیاب پرسنل', type: 'attendance', required: true, sectionId: 'وضعیت حضور و غیاب پرسنل', tabId: 'tab-1', width: 2 },
  // ───────────────────────── تب ۲: خوراک (همان جدول ثبت گزارش شیفت) ─────────────────────────
  { id: 'p8', key: 'feed_production_line_a', label: 'خوراک مصرفی خط A', type: 'matrix', sectionId: 'خوراک', tabId: 'tab-2', width: 2, matrixConfig: { rows: PRODUCTION_TIMES, columns: ['تناژ', 'نوع خوراک ۱', 'درصد ۱', 'نوع خوراک ۲', 'درصد ۲'], defaultValue: '' } },
  { id: 'p9', key: 'feed_production_line_b', label: 'خوراک مصرفی خط B', type: 'matrix', sectionId: 'خوراک', tabId: 'tab-2', width: 2, matrixConfig: { rows: PRODUCTION_TIMES, columns: ['تناژ', 'نوع خوراک ۱', 'درصد ۱', 'نوع خوراک ۲', 'درصد ۲'], defaultValue: '' } },
  { id: 'p10', key: 'feed_summary', label: 'خلاصه خوراک خط A و B', type: 'textarea', sectionId: 'خوراک', tabId: 'tab-2', width: 2, placeholder: 'نوع خوراک، درصد، زمان‌ها...' },
  { id: 'p11', key: 'total_production_a', label: 'مجموع تناژ خط A (تن)', type: 'number', sectionId: 'خوراک', tabId: 'tab-2', validation: { min: 0 }, placeholder: '0' },
  { id: 'p12', key: 'total_production_b', label: 'مجموع تناژ خط B (تن)', type: 'number', sectionId: 'خوراک', tabId: 'tab-2', validation: { min: 0 }, placeholder: '0' },
  // ───────────────────────── تب ۳: بالمیل (همان ساختار گزارش شیفت) ─────────────────────────
  { id: 'p13', key: 'ball_mills_data', label: 'وضعیت بالمیل‌ها', type: 'matrix', sectionId: 'بالمیل', tabId: 'tab-3', width: 2, matrixConfig: { rows: ['بالمیل ۱ خط A', 'بالمیل ۲ خط A', 'بالمیل ۱ خط B', 'بالمیل ۲ خط B'], columns: ['جریان 08 (A)', 'جریان 02 (A)', 'دانسیته 08', 'دانسیته 02', 'سایز گلوله', 'تعداد بشکه'], defaultValue: '' } },
  { id: 'p14', key: 'ball_mills_summary', label: 'خلاصه بالمیل', type: 'textarea', sectionId: 'بالمیل', tabId: 'tab-3', width: 2, placeholder: 'آمپر، دانسیته، شارژها، خط A و B...' },
  // ───────────────────────── تب ۴: هیدروسیکلون ─────────────────────────
  { id: 'p15', key: 'hydrocyclones_data', label: 'وضعیت هیدروسیکلون‌ها', type: 'matrix', sectionId: 'هیدروسیکلون', tabId: 'tab-4', width: 2, matrixConfig: { rows: ['هیدروسیکلون ۱ خط A', 'هیدروسیکلون ۲ خط A', 'هیدروسیکلون ۱ خط B', 'هیدروسیکلون ۲ خط B'], columns: ['فشار 08 (Bar)', 'زاویه 08', 'فشار 02 (Bar)', 'زاویه 02'], defaultValue: '' } },
  { id: 'p16', key: 'hydrocyclone_summary', label: 'خلاصه هیدروسیکلون', type: 'textarea', sectionId: 'هیدروسیکلون', tabId: 'tab-4', width: 2, placeholder: 'فشار، زاویه، سیکلون‌های فعال...' },
  // ───────────────────────── تب ۵: درام مگنت ─────────────────────────
  { id: 'p17', key: 'drum_magnet_line_a_single', label: 'درام تکی خط A', type: 'checkbox', sectionId: 'درام مگنت خط A', tabId: 'tab-5' },
  { id: 'p18', key: 'drum_magnet_line_a_upper', label: 'درام بالایی طبقاتی خط A', type: 'checkbox', sectionId: 'درام مگنت خط A', tabId: 'tab-5' },
  { id: 'p19', key: 'drum_magnet_line_a_middle', label: 'درام میانی طبقاتی خط A', type: 'checkbox', sectionId: 'درام مگنت خط A', tabId: 'tab-5' },
  { id: 'p20', key: 'drum_magnet_line_a_lower', label: 'درام پایینی طبقاتی خط A', type: 'checkbox', sectionId: 'درام مگنت خط A', tabId: 'tab-5' },
  { id: 'p21', key: 'drum_magnet_line_a_desc', label: 'توضیحات درام مگنت خط A', type: 'textarea', sectionId: 'درام مگنت خط A', tabId: 'tab-5', width: 2, placeholder: 'توضیحات...' },
  { id: 'p22', key: 'drum_magnet_line_b_single', label: 'درام تکی خط B', type: 'checkbox', sectionId: 'درام مگنت خط B', tabId: 'tab-5' },
  { id: 'p23', key: 'drum_magnet_line_b_upper', label: 'درام بالایی طبقاتی خط B', type: 'checkbox', sectionId: 'درام مگنت خط B', tabId: 'tab-5' },
  { id: 'p24', key: 'drum_magnet_line_b_middle', label: 'درام میانی طبقاتی خط B', type: 'checkbox', sectionId: 'درام مگنت خط B', tabId: 'tab-5' },
  { id: 'p25', key: 'drum_magnet_line_b_lower', label: 'درام پایینی طبقاتی خط B', type: 'checkbox', sectionId: 'درام مگنت خط B', tabId: 'tab-5' },
  { id: 'p26', key: 'drum_magnet_line_b_desc', label: 'توضیحات درام مگنت خط B', type: 'textarea', sectionId: 'درام مگنت خط B', tabId: 'tab-5', width: 2, placeholder: 'توضیحات...' },
  // ───────────────────────── تب ۶: فیلتر کنسانتره ─────────────────────────
  { id: 'p27', key: 'conc_filter_a_operator', label: 'اپراتور فیلتر کنسانتره خط A', type: 'text', sectionId: 'فیلتر کنسانتره خط A', tabId: 'tab-6', placeholder: 'انتخاب اپراتور...' },
  { id: 'p28', key: 'conc_filter_a_hours', label: 'مدت کارکرد فیلتر کنسانتره خط A', type: 'time', sectionId: 'فیلتر کنسانتره خط A', tabId: 'tab-6', placeholder: '00:00' },
  { id: 'p29', key: 'conc_filter_a_cloths', label: 'پارچه‌های فیلتر کنسانتره خط A', type: 'textarea', sectionId: 'فیلتر کنسانتره خط A', tabId: 'tab-6', width: 2, placeholder: 'پارچه‌ها...' },
  { id: 'p30', key: 'conc_filter_b_operator', label: 'اپراتور فیلتر کنسانتره خط B', type: 'text', sectionId: 'فیلتر کنسانتره خط B', tabId: 'tab-6', placeholder: 'انتخاب اپراتور...' },
  { id: 'p31', key: 'conc_filter_b_hours', label: 'مدت کارکرد فیلتر کنسانتره خط B', type: 'time', sectionId: 'فیلتر کنسانتره خط B', tabId: 'tab-6', placeholder: '00:00' },
  { id: 'p32', key: 'conc_filter_b_cloths', label: 'پارچه‌های فیلتر کنسانتره خط B', type: 'textarea', sectionId: 'فیلتر کنسانتره خط B', tabId: 'tab-6', width: 2, placeholder: 'پارچه‌ها...' },
  { id: 'p33', key: 'conc_filter_reserve_operator', label: 'اپراتور فیلتر کنسانتره رزرو', type: 'text', sectionId: 'فیلتر کنسانتره رزرو', tabId: 'tab-6', placeholder: 'انتخاب اپراتور...' },
  { id: 'p34', key: 'conc_filter_reserve_hours', label: 'مدت کارکرد فیلتر کنسانتره رزرو', type: 'time', sectionId: 'فیلتر کنسانتره رزرو', tabId: 'tab-6', placeholder: '00:00' },
  { id: 'p35', key: 'conc_filter_reserve_cloths', label: 'پارچه‌های فیلتر کنسانتره رزرو', type: 'textarea', sectionId: 'فیلتر کنسانتره رزرو', tabId: 'tab-6', width: 2, placeholder: 'پارچه‌ها...' },
  { id: 'p36', key: 'concentrate_filter_summary', label: 'خلاصه فیلتر کنسانتره', type: 'textarea', sectionId: 'فیلتر کنسانتره', tabId: 'tab-6', width: 2, placeholder: 'اپراتور، ساعت کار، پارچه‌ها...' },
  // ───────────────────────── تب ۷: تیکنر ─────────────────────────
  { id: 'p37', key: 'thickener_data', label: 'وضعیت تیکنرها', type: 'matrix', sectionId: 'تیکنر', tabId: 'tab-7', width: 2, matrixConfig: { rows: ['تیکنر ۱ خط A', 'تیکنر ۲ خط A', 'تیکنر ۳ خط A', 'تیکنر ۱ خط B', 'تیکنر ۲ خط B', 'تیکنر ۳ خط B'], columns: ['مدت کارکرد', 'خروجی کانال', 'فشار 08', 'فشار 11', 'فشار 02', 'فشار 05'], defaultValue: '' } },
  { id: 'p38', key: 'thickener_summary', label: 'خلاصه تیکنر', type: 'textarea', sectionId: 'تیکنر', tabId: 'tab-7', width: 2, placeholder: 'ساعت کار، خروجی کانال، فشار، جک...' },
  // ───────────────────────── تب ۸: فیلتر بازیافت ─────────────────────────
  { id: 'p39', key: 'rec_filter_a1_operator', label: 'اپراتور فیلتر بازیافت ۱ خط A', type: 'text', sectionId: 'فیلتر بازیافت خط A', tabId: 'tab-8', placeholder: 'انتخاب اپراتور...' },
  { id: 'p40', key: 'rec_filter_a1_hours', label: 'مدت کارکرد فیلتر بازیافت ۱ خط A', type: 'time', sectionId: 'فیلتر بازیافت خط A', tabId: 'tab-8', placeholder: '00:00' },
  { id: 'p41', key: 'rec_filter_a1_cloths', label: 'پارچه‌های فیلتر بازیافت ۱ خط A', type: 'textarea', sectionId: 'فیلتر بازیافت خط A', tabId: 'tab-8', placeholder: 'پارچه‌ها...' },
  { id: 'p42', key: 'rec_filter_a2_operator', label: 'اپراتور فیلتر بازیافت ۲ خط A', type: 'text', sectionId: 'فیلتر بازیافت خط A', tabId: 'tab-8', placeholder: 'انتخاب اپراتور...' },
  { id: 'p43', key: 'rec_filter_a2_hours', label: 'مدت کارکرد فیلتر بازیافت ۲ خط A', type: 'time', sectionId: 'فیلتر بازیافت خط A', tabId: 'tab-8', placeholder: '00:00' },
  { id: 'p44', key: 'rec_filter_a2_cloths', label: 'پارچه‌های فیلتر بازیافت ۲ خط A', type: 'textarea', sectionId: 'فیلتر بازیافت خط A', tabId: 'tab-8', placeholder: 'پارچه‌ها...' },
  { id: 'p45', key: 'rec_filter_b1_operator', label: 'اپراتور فیلتر بازیافت ۱ خط B', type: 'text', sectionId: 'فیلتر بازیافت خط B', tabId: 'tab-8', placeholder: 'انتخاب اپراتور...' },
  { id: 'p46', key: 'rec_filter_b1_hours', label: 'مدت کارکرد فیلتر بازیافت ۱ خط B', type: 'time', sectionId: 'فیلتر بازیافت خط B', tabId: 'tab-8', placeholder: '00:00' },
  { id: 'p47', key: 'rec_filter_b1_cloths', label: 'پارچه‌های فیلتر بازیافت ۱ خط B', type: 'textarea', sectionId: 'فیلتر بازیافت خط B', tabId: 'tab-8', placeholder: 'پارچه‌ها...' },
  { id: 'p48', key: 'rec_filter_b2_operator', label: 'اپراتور فیلتر بازیافت ۲ خط B', type: 'text', sectionId: 'فیلتر بازیافت خط B', tabId: 'tab-8', placeholder: 'انتخاب اپراتور...' },
  { id: 'p49', key: 'rec_filter_b2_hours', label: 'مدت کارکرد فیلتر بازیافت ۲ خط B', type: 'time', sectionId: 'فیلتر بازیافت خط B', tabId: 'tab-8', placeholder: '00:00' },
  { id: 'p50', key: 'rec_filter_b2_cloths', label: 'پارچه‌های فیلتر بازیافت ۲ خط B', type: 'textarea', sectionId: 'فیلتر بازیافت خط B', tabId: 'tab-8', placeholder: 'پارچه‌ها...' },
  { id: 'p51', key: 'recovery_filter_summary', label: 'خلاصه فیلتر بازیافت', type: 'textarea', sectionId: 'فیلتر بازیافت', tabId: 'tab-8', width: 2, placeholder: 'اپراتور، ساعت کار، پارچه‌ها...' },
  // ───────────────────────── تب ۹: توقفات و پمپ ─────────────────────────
  { id: 'p52', key: 'line_a_time_pair', label: 'کارکرد/توقف خط A', type: 'time_pair', sectionId: 'جمع زمان‌ها', tabId: 'tab-9', timePairConfig: { requireReasonWhenStop: true, reasonLabel: 'علت توقف خط A' }, validation: { totalMustEqualField: 'shift_duration' } },
  { id: 'p53', key: 'line_b_time_pair', label: 'کارکرد/توقف خط B', type: 'time_pair', sectionId: 'جمع زمان‌ها', tabId: 'tab-9', timePairConfig: { requireReasonWhenStop: true, reasonLabel: 'علت توقف خط B' }, validation: { totalMustEqualField: 'shift_duration' } },
  { id: 'p54', key: 'downtime_matrix', label: 'ماتریس توقفات', type: 'matrix', sectionId: 'جزئیات توقف', tabId: 'tab-9', width: 2, matrixConfig: { rows: ['خط A', 'خط B'], columns: ['مکانیکی', 'برقی', 'فرآیندی'], defaultValue: '0', enforceNumeric: true } },
  { id: 'p55', key: 'pump_process_active', label: 'پمپ‌های پروسس فعال', type: 'text', sectionId: 'پمپ‌ها', tabId: 'tab-9', placeholder: 'پمپ‌های ۱، ۲، ۳...' },
  { id: 'p56', key: 'pump_clean_water_active', label: 'پمپ‌های آب تمیز فعال', type: 'text', sectionId: 'پمپ‌ها', tabId: 'tab-9', placeholder: 'پمپ‌های ۱، ۲، ۳...' },
  { id: 'p57', key: 'pumps_summary', label: 'توضیحات پمپ‌ها', type: 'textarea', sectionId: 'پمپ‌ها', tabId: 'tab-9', width: 2, placeholder: 'پمپ فرآیندی، آب تمیز...' },
  { id: 'p58', key: 'shift_descriptions', label: 'توضیحات شیفت', type: 'repeatable_list', sectionId: 'تحویل شیفت', tabId: 'tab-9', width: 2, repeatableListConfig: { placeholder: 'توضیح...', minItems: 1 } },
  { id: 'p59', key: 'next_actions', label: 'اقدامات شیفت بعد', type: 'repeatable_list', sectionId: 'تحویل شیفت', tabId: 'tab-9', width: 2, repeatableListConfig: { placeholder: 'اقدام بعدی...', minItems: 1 } },
  { id: 'p60', key: 'general_notes', label: 'توضیحات عمومی', type: 'textarea', sectionId: 'تحویل شیفت', tabId: 'tab-9', width: 2 },
];

export const DOWNTIME_ABC_PRESET: ReportFieldSchema[] = [
  {
    id: 'd1',
    key: 'line_a_time_pair',
    label: 'کارکرد/توقف خط A',
    type: 'time_pair',
    sectionId: 'جمع زمان‌ها',
    tabId: 'downtime',
    timePairConfig: { requireReasonWhenStop: true, reasonLabel: 'علت توقف خط A' },
    validation: { totalMustEqualField: 'shift_duration' },
  },
  {
    id: 'd2',
    key: 'line_b_time_pair',
    label: 'کارکرد/توقف خط B',
    type: 'time_pair',
    sectionId: 'جمع زمان‌ها',
    tabId: 'downtime',
    timePairConfig: { requireReasonWhenStop: true, reasonLabel: 'علت توقف خط B' },
    validation: { totalMustEqualField: 'shift_duration' },
  },
  {
    id: 'd4',
    key: 'downtime_matrix_ab',
    label: 'ماتریس توقفات خطوط A/B',
    type: 'matrix',
    sectionId: 'جزئیات توقف',
    tabId: 'downtime',
    width: 2,
    matrixConfig: { rows: ['خط A', 'خط B'], columns: ['مکانیکی', 'برقی', 'فرآیندی'], defaultValue: '0', enforceNumeric: true },
  },
];

export const MATRIX_QUERY_TABLES = [
  { id: 'work_orders', label: 'دستور کارها' },
  { id: 'shifts', label: 'شیفت' },
  { id: 'personnel', label: 'پرسنل' },
  { id: 'equipment', label: 'تجهیزات' },
  { id: 'parts', label: 'قطعات' },
  { id: 'shift_reports', label: 'گزارشات شیفت' },
  { id: 'shift_types', label: 'نوبت کاری' },
  { id: 'locations', label: 'محل استقرار' },
  { id: 'part_requests', label: 'درخواست قطعات' },
  { id: 'equipment_classes', label: 'کلاس تجهیزات' },
  { id: 'equipment_groups', label: 'گروه تجهیزات' },
];

export const SELECT_OPTIONS_TABLES = [
  { id: 'shifts', label: 'شیفت' },
  { id: 'shift_types', label: 'نوبت کاری' },
  { id: 'personnel', label: 'پرسنل' },
  { id: 'user_groups', label: 'گروه‌های کاربری' },
  { id: 'locations', label: 'محل استقرار' },
  { id: 'measurement_units', label: 'واحدهای اندازه‌گیری' },
  { id: 'work_activity_types', label: 'نوع فعالیت' },
  { id: 'work_types', label: 'نوع کار' },
  { id: 'work_order_priorities', label: 'اولویت انجام' },
  { id: 'equipment_classes', label: 'کلاس تجهیزات' },
  { id: 'equipment_groups', label: 'گروه تجهیزات' },
  { id: 'equipment', label: 'تجهیزات' },
  { id: 'parts', label: 'قطعات' },
  { id: 'org_chart', label: 'چارت سازمانی' },
];

export const SELECT_OPTIONS_TABLE_CONFIG: Record<string, { labelCol: string; valueCol: string }> = {
  shifts: { labelCol: 'name', valueCol: 'code' },
  shift_types: { labelCol: 'title', valueCol: 'value' },
  personnel: { labelCol: 'full_name', valueCol: 'id' },
  user_groups: { labelCol: 'name', valueCol: 'code' },
  locations: { labelCol: 'name', valueCol: 'code' },
  measurement_units: { labelCol: 'title', valueCol: 'id' },
  work_activity_types: { labelCol: 'name', valueCol: 'code' },
  work_types: { labelCol: 'name', valueCol: 'code' },
  work_order_priorities: { labelCol: 'name', valueCol: 'code' },
  equipment_classes: { labelCol: 'name', valueCol: 'code' },
  equipment_groups: { labelCol: 'name', valueCol: 'code' },
  equipment: { labelCol: 'name', valueCol: 'code' },
  parts: { labelCol: 'name', valueCol: 'code' },
  org_chart: { labelCol: 'name', valueCol: 'code' },
};
