-- مایگریشن: جدول فرمت‌های کدگذاری با اتصال به گزارش/منو
-- Idempotent — safe to re-run

CREATE TABLE IF NOT EXISTS coding_formats (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  prefix_value text NOT NULL,
  label text NOT NULL,
  linked_to text,
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_coding_formats_linked_to ON coding_formats (linked_to);
CREATE INDEX IF NOT EXISTS ix_coding_formats_sort ON coding_formats (sort_order);

-- داده‌های اولیه — فقط اگر جدول خالی است یا رکورد با این linked_to/prefix وجود ندارد
-- 🔒 FIX: استفاده از ON CONFLICT برای جلوگیری از duplicate key error

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'WO', 'دستور کار', '/work-orders', 1
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/work-orders' OR upper(trim(prefix_value)) = 'WO')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'PM', 'برنامه PM', '/pm-scheduler', 2
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/pm-scheduler' OR upper(trim(prefix_value)) = 'PM')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'PR', 'درخواست قطعه', '/part-requests', 3
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/part-requests' OR upper(trim(prefix_value)) = 'PR')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'PUR', 'درخواست خرید', '/purchases', 4
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/purchases' OR upper(trim(prefix_value)) = 'PUR')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'MT', 'صورتجلسه', '/meetings', 5
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/meetings' OR upper(trim(prefix_value)) = 'MT')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'SUG', 'پیشنهاد', '/suggestions', 6
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/suggestions' OR upper(trim(prefix_value)) = 'SUG')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'HSE', 'گزارش HSE', '/hse-report', 7
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/hse-report' OR upper(trim(prefix_value)) = 'HSE')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'LAB', 'گزارش آزمایشگاه', '/lab-report', 8
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/lab-report' OR upper(trim(prefix_value)) = 'LAB')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'SCL', 'باسکول', '/scale-report', 11
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/scale-report' OR upper(trim(prefix_value)) = 'SCL')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'DOC', 'سند فنی', '/documents', 12
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/documents' OR upper(trim(prefix_value)) = 'DOC')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'PROJ', 'پروژه', '/projects', 13
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/projects' OR upper(trim(prefix_value)) = 'PROJ')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'TRN', 'دوره آموزشی', '/training-courses', 14
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE linked_to = '/training-courses' OR upper(trim(prefix_value)) = 'TRN')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'PTW', 'مجوز کار', '/permits', 15
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE upper(trim(prefix_value)) = 'PTW')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'W-IN', 'ورود انبار', NULL, 9
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE upper(trim(prefix_value)) = 'W-IN')
ON CONFLICT DO NOTHING;

INSERT INTO coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'W-OUT', 'خروج انبار', NULL, 10
WHERE NOT EXISTS (SELECT 1 FROM coding_formats WHERE upper(trim(prefix_value)) = 'W-OUT')
ON CONFLICT DO NOTHING;
