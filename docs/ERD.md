# نمودار ارتباط موجودیت‌ها (ERD) — NewRay-GLM_5.2

> این ERD بر اساس خروجی واقعی دیتابیس (۸ کوئری) ساخته شده است.
> تاریخ: بر اساس داده‌های زنده دیتابیس `newray`

---

## آمار کلی دیتابیس

| متریک | مقدار |
|-------|-------|
| تعداد جداول | ۸۰ |
| تعداد Foreign Key | ۸۲ |
| تعداد ایندکس‌ها | ۳۴۳ |
| تعداد توابع SQL | ۱۲۰ |
| تعداد RLS policies | ۲۸۱ |
| جداول با داده | ۶۰ |
| جداول خالی | ۲۰ |

---

## بلوک‌های اصلی (Domain Modules)

### ۱) بلوک احراز هویت و کاربران

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   app_users     │────▶│    personnel    │────▶│   org_chart     │
│─────────────────│     │─────────────────│     │─────────────────│
│ id (PK)         │     │ id (PK)         │     │ id (PK)         │
│ username        │     │ full_name       │     │ name            │
│ password_hash   │     │ personnel_code  │     │ parent_id ──────┼─┐ (self-ref)
│ role            │     │ org_unit_id ────┼─┐   │ manager_id ─────┼─┘ (→personnel)
│ personnel_id ───┼─┐   │ profile_picture │ │   │ code            │
│ is_default_pwd  │ │   │ unit            │ │   └─────────────────┘
│ color_theme     │ │   └─────────────────┘ │
│ dark_mode       │ │                       │
│ snow_mode       │ │   ┌─────────────────┐ │
│ avatar          │ │   │  user_groups    │ │
└────────┬────────┘ │   │─────────────────│ │
         │          │   │ id (PK)         │ │
         │          │   │ code            │ │
         │          │   │ name            │ │
         │          │   └────────┬────────┘ │
         │          │            │          │
         │          │   ┌────────▼────────┐ │
         │          │   │ group_permissions│ │
         │          │   │─────────────────│ │
         │          │   │ group_id ───────┼─┘
         │          │   │ permission_key ─┼──▶ permission_definitions
         │          │   └─────────────────┘
         │          │
         │          │   ┌─────────────────────┐
         │          └──▶│ user_permission_    │
         │              │    overrides        │
         │              │─────────────────────│
         │              │ user_id ────────────┼──▶ app_users
         │              │ permission_key ─────┼──▶ permission_definitions
         │              └─────────────────────┘
         │
         │   ┌─────────────────────┐
         ├─▶│ personal_notes      │ (RLS per-user)
         │   │─────────────────────│
         │   │ user_id ────────────┼──▶ app_users
         │   └─────────────────────┘
         │
         │   ┌─────────────────────┐
         ├─▶│ user_column_prefs    │ (RLS per-user)
         │   │─────────────────────│
         │   │ user_id ────────────┼──▶ app_users
         │   └─────────────────────┘
         │
         │   ┌─────────────────────┐
         ├─▶│ system_logs          │
         │   │─────────────────────│
         │   │ user_id ────────────┼──▶ app_users
         │   └─────────────────────┘
         │
         │   ┌─────────────────────┐
         └─▶│ announcement_acks    │ (RLS per-user)
             │─────────────────────│
             │ user_id ────────────┼──▶ app_users
             │ app_settings_id ────┼──▶ app_settings
             └─────────────────────┘
```

### ۲) بلوک تجهیزات و دارایی‌ها

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ equipment_classes│     │ equipment_groups │     │    equipment     │
│──────────────────│     │──────────────────│     │──────────────────│
│ id (PK)          │◀────│ id (PK)          │◀────│ id (PK)          │
│ code             │     │ class_id ────────┼─┐   │ code             │
│ name             │     │ name             │ │   │ name             │
└──────────────────┘     └──────────────────┘ │   │ class_id ────────┼──▶ equipment_classes
                                              │   │ group_id ────────┼──▶ equipment_groups
┌──────────────────┐                          │   │ location_id ─────┼──▶ locations
│ equipment_local_ │                          │   └────────┬─────────┘
│      names       │                          │            │
│──────────────────│                          │            │
│ id (PK)          │                          │   ┌────────▼─────────┐
│ class_id ────────┼──▶ equipment_classes     │   │ equipment_boms   │
│ group_id ────────┼──▶ equipment_groups      │   │──────────────────│
│ local_name       │                          │   │ equipment_id ────┼──▶ equipment
└──────────────────┘                          │   │ part_id ────────┼──▶ parts
                                              │   └──────────────────┘
┌──────────────────┐                          │
│   locations      │                          │   ┌──────────────────┐
│──────────────────│                          │   │ equipment_tree   │
│ id (PK)          │◀───┐                     │   │──────────────────│
│ name             │    │                     │   │ equipment_id ────┼──▶ equipment
│ code             │    │                     │   │ parent_id ───────┼─┐ (self-ref)
│ parent_id ───────┼─┐  │                     │   └──────────────────┘ │
└──────────────────┘ │  │                     │                        │
                     │  │  ┌──────────────────┐                        │
                     │  └──│  work_orders     │                        │
                     │     │  equipment_id ───┼────────────────────────┘
                     │     └──────────────────┘
                     │
                     │  ┌──────────────────┐
                     └──│ work_permits     │
                        │  equipment_id ───┼──▶ equipment
                        └──────────────────┘
```

### ۳) بلوک دستور کار و نگهداری

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│   work_orders    │     │ maintenance_plans│     │    pm_plans      │
│──────────────────│     │──────────────────│     │──────────────────│
│ id (PK)          │     │ id (PK)          │     │ id (PK)          │
│ tracking_code    │     │ code             │     │ title            │
│ requester_id ────┼──▶  │ equipment_id ────┼──▶  │ equipment_id ────┼──▶ equipment
│ equipment_id ────┼──▶  │ activity_card_id │     │ frequency_type   │
│ location_id ─────┼──▶  └──────────────────┘     │ frequency_value  │
│ status           │                              │ next_run_date    │
│ priority         │     ┌──────────────────┐     │ last_run_date    │
│ downtime         │     │  activity_cards  │     └──────────────────┘
│ repair_time      │     │──────────────────│
│ labor_details    │     │ id (PK)          │     ┌──────────────────┐
│ used_parts       │     │ name             │     │ service_repair_  │
│ source_pm_plan_id┼──▶  └────────┬─────────┘     │    requests      │
└────────┬─────────┘              │               │──────────────────│
         │                        │               │ id (PK)          │
         │   ┌────────────────────▼─┐             │ equipment_id ────┼──▶ equipment
         │   │  checklist_items     │             │ requester_id ────┼──▶ app_users
         │   │──────────────────────│             └──────────────────┘
         │   │ activity_card_id ────┼──▶ activity_cards
         │   │ description          │
         │   └──────────────────────┘
         │
         │   ┌──────────────────────┐
         ├─▶│ part_requests        │
         │   │──────────────────────│
         │   │ work_order_id ───────┼──▶ cartable_items (نه work_orders!)
         │   │ requester_id ────────┼──▶ app_users
         │   └──────────────────────┘
         │
         │   ┌──────────────────────┐
         └─▶│ inspections          │
             │──────────────────────│
             │ equipment_uuid ──────┼──▶ equipment
             │ activity_card_id ────┼──▶ activity_cards
             │ maintenance_plan_id ─┼──▶ maintenance_plans
             └──────────────────────┘
```

### ۴) بلوک گردش کار و کارتابل

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ process_modules  │     │workflow_definitns│     │  cartable_items  │
│──────────────────│     │──────────────────│     │──────────────────│
│ id (PK)          │◀────│ id (PK)          │     │ id (PK)          │
│ slug             │     │ process_module_  │     │ workflow_id ────┼──▶ workflow_definitions
│ module_key       │     │    slug ─────────┼─┐   │ tracking_code    │
│ entity_table     │     │ steps            │     │ module           │
│ active_workflow_ │     └──────────────────┘ │   │ initiator_id ────┼──▶ app_users
│    id ───────────┼──▶  ┌──────────────────┐ │   │ assignee_id ────┼──▶ app_users
│ form_route       │     │ workflow_history │ │   │ status           │
└──────────────────┘     │──────────────────│ │   │ entity_id        │
                         │ cartable_item_id ┼─┼──▶│ entity_table     │
                         │ actor_id ────────┼─┘   │ data (jsonb)     │
                         └──────────────────┘     └────────┬─────────┘
                                                           │
                         ┌──────────────────┐              │
                         │cartable_item_reads│◀─────────────┤ (RLS per-user)
                         │──────────────────│              │
                         │ cartable_item_id ┼──────────────┘
                         │ user_id ─────────┼──▶ app_users
                         └──────────────────┘
```

### ۵) بلوک قطعات و انبار

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ part_categories  │     │      parts       │     │measurement_units │
│──────────────────│     │──────────────────│     │──────────────────│
│ id (PK)          │◀────│ id (PK)          │     │ id (PK)          │
│ name             │     │ code             │     │ title            │
│ parent_id ───────┼─┐   │ name             │     │ symbol           │
└──────────────────┘ │   │ category_id ─────┼──▶  └──────────────────┘
                     │   │ stock_unit_id ───┼──▶  measurement_units
                     │   │ consumption_unit │──▶  measurement_units
                     │   │ stock_quantity   │
                     │   └────────┬─────────┘
                     │            │
                     │   ┌────────▼─────────┐
                     │   │ equipment_boms   │
                     │   │ part_id ─────────┼──▶ parts
                     │   │ equipment_id ────┼──▶ equipment
                     │   └──────────────────┘
                     │
                     │   ┌──────────────────┐
                     └──▶│ part_request_    │
                         │     items        │
                         │──────────────────│
                         │ request_id ──────┼──▶ part_requests
                         │ part_id ─────────┼──▶ parts
                         └──────────────────┘
```

### ۶) بلوک گزارش‌های پویا

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│report_definitions│     │  report_records  │     │ report_templates │
│──────────────────│     │──────────────────│     │──────────────────│
│ id (PK)          │◀────│ id (PK)          │     │ id (PK)          │
│ slug             │     │ definition_id ───┼──▶  │ template_key     │
│ title            │     │ payload (jsonb)  │     │ title            │
│ schema (jsonb)   │     │ tracking_code    │     │ body (jsonb)     │
└────────┬─────────┘     └──────────────────┘     │ is_active        │
         │                                         │ created_by ──────┼──▶ app_users
         │   ┌──────────────────┐                  └──────────────────┘
         └──▶│  report_modules  │
             │──────────────────│     ┌──────────────────┐
             │ id (PK)          │     │ field_column_    │
             │ definition_slug ─┼─┐   │    mappings      │
             │ title            │ │   │──────────────────│
             │ icon             │ │   │ (تعریف فیلدها)   │
             │ entity_table     │ │   └──────────────────┘
             └──────────────────┘ │
                                  └──▶ report_definitions
```

### ۷) بلوک گزارش‌های تخصصی

```
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│  shift_reports   │  │   lab_reports    │  │ warehouse_reports│
│──────────────────│  │──────────────────│  │──────────────────│
│ supervisor_id ───┼─▶│ operator_id ────┼─▶ │ operator_id ────┼─▶ app_users
└──────────────────┘  └──────────────────┘  │ part_id ────────┼─▶ parts
                                            └──────────────────┘
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│  scale_reports   │  │ production_reports│  │   hse_reports    │
│──────────────────│  │──────────────────│  │──────────────────│
│ operator_id ────┼─▶ │ (dynamic)        │  │ (dynamic)        │
└──────────────────┘  └──────────────────┘  └──────────────────┘

┌──────────────────┐  ┌──────────────────┐
│control_room_rprt │  │  work_permits    │
│──────────────────│  │──────────────────│
│ (dynamic)        │  │ requester_id ────┼─▶ app_users
└──────────────────┘  │ equipment_id ────┼─▶ equipment
                      │ approver_id ────┼─▶ app_users
                      └──────────────────┘
```

### ۸) بلوک پروژه‌ها و مهندسی

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│    projects      │     │project_milestones│     │project_objectives│
│──────────────────│     │──────────────────│     │──────────────────│
│ id (PK)          │◀────│ project_id ──────┼──▶  │ project_id ──────┼──▶ projects
│ manager_id ──────┼──▶  └──────────────────┘     └──────────────────┘
│ title            │     ┌──────────────────┐
│ status           │     │project_attachment│     ┌──────────────────┐
└──────────────────┘     │──────────────────│     │technical_documents│
                         │ project_id ──────┼──▶  │──────────────────│
                         └──────────────────┘     │ (dynamic)        │
                                                  └──────────────────┘
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ meeting_minutes  │     │technical_suggests│     │ performance_eval │
│──────────────────│     │──────────────────│     │──────────────────│
│ creator_id ──────┼──▶  │ user_id ─────────┼──▶  │ personnel_id ────┼──▶ personnel
└──────────────────┘     └──────────────────┘     │ evaluator_id ────┼──▶ app_users
                                                  └──────────────────┘
```

---

## جداول کمکی (Lookup)

```
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│     shifts       │  │   shift_types    │  │work_activity_types│
│──────────────────│  │──────────────────│  │──────────────────│
│ id (PK)          │  │ id (PK)          │  │ id (PK)          │
│ name             │  │ title            │  │ name             │
│ code             │  │ value            │  │ code             │
│ sort_order       │  └──────────────────┘  └──────────────────┘
└──────────────────┘
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│   work_types     │  │work_order_priorit│  │work_order_status │
│──────────────────│  │──────────────────│  │──────────────────│
│ id (PK)          │  │ id (PK)          │  │ id (PK)          │
│ name             │  │ name             │  │ name             │
│ code             │  │ code             │  │ code             │
└──────────────────┘  └──────────────────┘  └──────────────────┘
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│ coding_formats   │  │ tracking_prefixes│  │  app_settings    │
│──────────────────│  │──────────────────│  │──────────────────│
│ id (PK)          │  │ id (PK)          │  │ id (PK)          │
│ entity_type      │  │ prefix           │  │ org_name         │
│ pattern          │  │ module           │  │ org_logo         │
└──────────────────┘  └──────────────────┘  │ session_timeout  │
                                            └──────────────────┘
```

---

## جدول data_change_audit (مستقل)

```
┌──────────────────────┐
│  data_change_audit   │
│──────────────────────│
│ id (PK)              │
│ table_name           │
│ record_id            │
│ operation            │
│ changed_by           │
│ changed_at           │
│ old_data (jsonb)     │
│ new_data (jsonb)     │
└──────────────────────┘
(trigger روی 28 جدول فعال است)
```

---

## نقاط ضعف دیتابیس (بر اساس داده‌های واقعی)

### 🔴 بحرانی (Critical)

#### ۱) RLS روی هیچ جدولی FORCE نشده
- **وضعیت**: ۷۹ جدول RLS فعال دارند اما **هیچ‌کدام FORCE نشده‌اند**
- **۴ جدول RLS غیرفعال**: `group_permissions`, `permission_definitions`, `tracking_code_sequences`, `user_permission_overrides`
- **ریسک**: table owner می‌تواند RLS را bypass کند
- **راهکار**: `ALTER TABLE ... FORCE ROW LEVEL SECURITY` روی همه جداول

#### ۲) Policy `newray_app_all` روی همه جداول
- **وضعیت**: migration `newray_app_rls.sql` یک policy `USING(true)` روی همه جداول ساخته
- **ریسک**: RLS فعال است اما هیچ محدودیتی اعمال نمی‌کند (تئاتر)
- **راهکار**: migration `zz_rls_real_enforcement.sql` (قبلاً ساختم) را اجرا کنید

#### ۳) `part_requests.work_order_id` به `cartable_items` ارجاع می‌دهد (نه work_orders)
- **مشکل**: این یک design oddity است — درخواست قطعه به آیتم کارتابل وصل می‌شود، نه مستقیم به دستور کار
- **ریسک**: اگر آیتم کارتابل حذف شود، ارتباط قطع می‌شود
- **راهکار**: بررسی طراحی — آیا باید مستقیم به `work_orders` وصل شود؟

### 🟠 مهم (High)

#### ۴) ۳۸ ستون تاریخ به‌صورت text
- **مشکل**: ستون‌های تاریخ (مثل `created_at` در messages، `request_date` در work_orders) به‌صورت `text` به‌جای `date`/`timestamptz`
- **ریسک**: query‌های تاریخ کند، sort نادرست، invalid data
- **راهکار**: migrate به `date`/`timestamptz`

#### ۵) ۶۶ FK بدون `ON DELETE` rule
- **مشکل**: ۶۶ از ۸۲ FK با `NO ACTION` تنظیم شده‌اند — حذف رکورد والد خطا می‌دهد
- **ریسک**: حذف داده سخت می‌شود (orphan prevention اما نه cleanup)
- **راهکار**: تعیین `ON DELETE SET NULL` یا `CASCADE` برای FK‌های مناسب

#### ۶) نبود GIN index روی jsonb‌های پرکاربرد
- **مشکل**: ۵۵ ستون jsonb وجود دارد اما فقط ۱ GIN index
- **جداول نیازمند**: `data_change_audit.new_data`, `work_orders.labor_details`, `cartable_items.data`, `report_records.payload`
- **راهکار**: `CREATE INDEX ... USING GIN (column)`

#### ۷) ۲۰ جدول کاملاً خالی
- **مشکل**: جداولی مثل `work_permits`, `inspections`, `checklist_items`, `equipment_boms`, `equipment_tree` صفر رکورد دارند
- **ریسک**: یا feature پیاده‌سازی نشده، یا کاربر استفاده نکرده
- **راهکار**: بررسی UI این ماژول‌ها

### 🟡 متوسط (Medium)

#### ۸) ۲ سیستم بازرسی موازی
- **مشکل**: هم `inspections` + `checklist_results` و هم `report_definitions` برای بازرسی استفاده می‌شوند
- **راهکار**: یکپارچه‌سازی

#### ۹) `report_control_room` و `control_room_reports` همزمان
- **مشکل**: دو جدول برای یک مفهوم (legacy + dynamic)
- **راهکار**: حذف legacy پس از migration کامل

#### ۱۰) نبود `schema_migrations` tracking table
- **مشکل**: migration runner بدون tracking — خطر اجرای دوباره
- **راهکار**: ساخت جدول `schema_migrations`

#### ۱۱) `production_reports` فقط ۱ رکورد
- **مشکل**: جدول گزارش تولید فقط ۱ رکورد دارد — ممکن است feature کامل نباشد
- **راهکار**: بررسی UI

### 🟢 نکات مثبت

- ✅ ۸۲ FK تعریف شده (یکپارچگی داده خوب)
- ✅ ۳۴۳ ایندکس (پوشش خوب)
- ✅ ۲۸۱ RLS policy (حتی اگر برخی باز باشند)
- ✅ self-reference در `org_chart`, `locations`, `equipment_tree`, `part_categories` (hierarchy)
- ✅ audit trigger روی ۲۸ جدول
- ✅ `tracking_code_sequences` با atomic sequence (race condition ندارد)
- ✅ نقش `newray_app` با least-privilege
- ✅ ۱۲۰ تابع SQL (منطق سمت دیتابیس غنی)

---

## پیشنهادهای اصلاحی (Quick Wins)

### ۱) FORCE RLS روی همه جداول (۱ خط SQL)
```sql
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT relname FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
  LOOP
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t.relname);
  END LOOP;
END $$;
```

### ۲) GIN index روی jsonb‌های پرکاربرد
```sql
CREATE INDEX IF NOT EXISTS idx_audit_new_data_gin ON public.data_change_audit USING GIN (new_data);
CREATE INDEX IF NOT EXISTS idx_work_orders_labor_gin ON public.work_orders USING GIN (labor_details);
CREATE INDEX IF NOT EXISTS idx_cartable_data_gin ON public.cartable_items USING GIN (data);
CREATE INDEX IF NOT EXISTS idx_report_payload_gin ON public.report_records USING GIN (payload);
```

### ۳) فعال‌سازی RLS روی جداول غیرفعال
```sql
ALTER TABLE public.group_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permission_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_permission_overrides ENABLE ROW LEVEL SECURITY;
```

---

## خلاصه

دیتابیس **ساختار خوبی** دارد — ۸۰ جدول، ۸۲ FK، ۳۴۳ ایندکس، ۱۲۰ تابع. اما چند **نقطه ضعف بحرانی** وجود دارد:

1. **RLS تئاتر** — فعال اما FORCE نشده و policy باز
2. **تاریخ‌های text** — ۳۸ ستون نیاز به migrate دارند
3. **FK بدون ON DELETE** — ۶۶ FK نیاز به rule دارند
4. **نبود GIN روی jsonb** — query‌های کند

با رفع این موارد + اجرای `zz_rls_real_enforcement.sql`، دیتابیس به سطح production-ready می‌رسد.
