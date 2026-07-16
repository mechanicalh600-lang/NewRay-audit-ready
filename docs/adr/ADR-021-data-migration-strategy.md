# ADR-021: Data Migration Strategy — فرق با Schema Migration

**Status:** Accepted
**Date:** RC4 Phase 5

## Context

CTO گفت:
> «Migration دارید. Rollback دارید. خوب است. اما سؤال بعدی: آیا Data Migration هم دارید؟ Schema Migration با Data Migration فرق دارد. اگر ساختار فرم تغییر کند، رکوردهای قدیمی چه می‌شوند؟»

## Decision

**تفکیک واضح سه نوع migration:**

### ۱. Schema Migration
تغییر ساختار دیتابیس (DDL):
```sql
ALTER TABLE work_orders ADD COLUMN priority TEXT;
CREATE INDEX idx_work_orders_status ON work_orders (status);
```
- **ابزار:** `supabase/migrations/*.sql`
- **Rollback:** `supabase/migrations/rollback/*.sql`

### ۲. Data Migration
تغییر داده‌های موجود (DML):
```sql
-- تبدیل status قدیمی به جدید
UPDATE work_orders SET status = 'SUBMITTED' WHERE status = 'PENDING';
-- backfill default value
UPDATE work_orders SET priority = 'MEDIUM' WHERE priority IS NULL;
```
- **ابزار:** `supabase/data-migrations/*.sql`
- **Rollback:** `supabase/data-migrations/rollback/*.sql`

### ۳. Form Schema Evolution
تغییر ساختار فرم پویا (Dynamic Forms):
```typescript
// Form V1: { title, description, assignee }
// Form V2: { title, description, assignee, priority, assetRef }
// رکوردهای قدیمی با V1 ذخیره شده‌اند، باید با V2 خوانده شوند.
```
- **ابزار:** Upcaster Pattern + Snapshot Versioning

## Form Schema Evolution (مهم‌ترین)

### مشکل:
وقتی فرم پویا (Dynamic Form) تغییر می‌کند:
- رکوردهای قدیمی با schema قدیمی در DB هستند.
- فرم جدید فیلد جدید توقع دارد.
- اگر فرم جدید فیلد قدیمی را حذف کند، داده‌های قدیمی گم می‌شوند.

### راه‌حل: Snapshot + Upcaster

#### ۱. Snapshot در زمان ذخیره
هر رکورد در زمان ذخیره، snapshot از schema فعلی فرم را هم ذخیره می‌کند:
```sql
-- report_records
{
  id: 'rec-1',
  data: { title: '...', description: '...' },
  schema_snapshot: { version: '1.0.0', fields: ['title', 'description'] },
  created_at: '2024-01-01'
}
```

#### ۲. Upcaster هنگام خواندن
وقتی رکورد خوانده می‌شود، اگر schema تغییر کرده باشد، upcaster آن را به نسخه فعلی تبدیل می‌کند:

```typescript
// infra/form-upcasters.ts
const formUpcasters: Record<string, (data: any, snapshot: any) => any> = {
  // Form V1 → V2: افزودن priority پیش‌فرض
  'work_order_form:1.0.0→2.0.0': (v1Data, snapshot) => ({
    ...v1Data,
    priority: v1Data.priority || 'MEDIUM', // default
    assetRef: v1Data.assetRef || null,     // new field
  }),
};

export function upcastFormData(data: any, snapshot: { version: string; formKey: string }): any {
  const currentVersion = metadataKernel.resolve(snapshot.formKey)?.version;
  if (!currentVersion) return data; // form حذف شده
  
  if (snapshot.version === semVerToString(currentVersion)) {
    return data; // same version، no upcast needed
  }
  
  // پیدا کردن upcaster مناسب
  const upcasterKey = `${snapshot.formKey}:${snapshot.version}→${semVerToString(currentVersion)}`;
  const upcaster = formUpcasters[upcasterKey];
  if (!upcaster) {
    console.warn(`No upcaster for ${upcasterKey}`);
    return data; // return as-is (best effort)
  }
  
  return upcaster(data, snapshot);
}
```

#### ۳. Lazy Migration (در زمان خواندن)
رکورد در DB با schema قدیمی باقی می‌ماند. فقط هنگام خواندن، upcast می‌شود.
- مزیت: بدون downtime.
- عیب: schema قدیمی در DB باقی می‌ماند (تا cleanup).

#### ۴. Background Migration (اختیاری)
اگر حجم رکوردها زیاد بود، background job آن‌ها را تدریجاً به نسخه جدید مهاجرت می‌دهد:
```sql
-- هر روز ۱۰۰۰ رکورد
UPDATE report_records 
SET data = upcast(data, schema_snapshot),
    schema_snapshot = '{"version": "2.0.0", ...}'
WHERE schema_snapshot->>'version' = '1.0.0'
LIMIT 1000;
```

## Data Migration Patterns

### Pattern ۱: Backfill
وقتی فیلد جدید با default value اضافه می‌شود:
```sql
UPDATE work_orders SET priority = 'MEDIUM' WHERE priority IS NULL;
```

### Pattern ۲: Transform
وقتی type یا format تغییر می‌کند:
```sql
-- تبدیل timestamp از string به TIMESTAMPTZ
UPDATE work_orders 
SET created_at = TO_TIMESTAMP(created_at_old, 'YYYY-MM-DD HH24:MI:SS')
WHERE created_at_old IS NOT NULL;
```

### Pattern ۳: Split
وقتی یک جدول به دو جدول تقسیم می‌شود:
```sql
-- Split: assets → assets + asset_categories
INSERT INTO asset_categories (id, name)
SELECT DISTINCT category, category FROM assets;

UPDATE assets SET category_id = (
  SELECT id FROM asset_categories WHERE name = assets.category
);
```

### Pattern ۴: Merge
وقتی دو جدول یکی می‌شوند:
```sql
INSERT INTO work_orders (id, tracking_code, ...)
SELECT id, tracking_code, ... FROM old_maintenance_requests;
```

## Tooling

### اسکریپت Data Migration
```bash
npm run db:migrate:data -- --name=001_backfill_priority
```

### Verification
هر data migration باید:
1. Pre-check: تعداد رکوردهای نیاز به migration.
2. Execute: اجرای migration.
3. Post-check: تأیید همه رکوردها migrated شدند.
4. Rollback script: برای برگشت.

## Consequences

### مثبت:
- رکوردهای قدیمی بعد از تغییر فرم قابل خواندن هستند.
- بدون downtime.
- Audit trail (snapshot نشان می‌دهد کدام نسخه ذخیره شده).

### منفی:
- هر رکورد snapshot دارد (حجم بیشتر).
- Upcaster‌ها باید نوشته و تست شوند.
- پیچیدگی runtime (upcast در هر خواندن).

## Migration Plan

### مرحله ۱ (RC5): Foundation
- جدول `report_records` قبلاً `schema_snapshot` دارد (RC2).
- ساخت `infra/form-upcasters.ts`.
- تست upcaster‌ها.

### مرحله ۲ (RC5-Q2): اولین Upcaster
- وقتی اولین breaking change در فرم رخ داد، upcaster بنویس.
- Lazy migration فعال.

### مرحله ۳ (RC6): Background Migration
- اسکریپت background برای bulk migration.
- Cleanup رکوردهای قدیمی.

## Tool Independence (اصل ۱۱)

این طراحی مبتنی بر:
- **Martin Fowler** "Evolutionary Database Design"
- **Event Sourcing** Upcaster pattern
- **Pramod Sadalage** "Refactoring Databases"

طراحی مستقل از ابزار است.

## References

- Constitution اصل ۶ (Migration Rollback)
- Constitution اصل ۵ (Metadata منبع حقیقت)
- Martin Fowler: "Evolutionary Database Design"
- ADR-015 (Domain Event Versioning — الگوی مشابه)
