# ADR-012: Multi-Tenant Strategy — Schema Ready Now, Activation in RC6

**Status:** Accepted (پس از تبادل نظر با CTO)
**Date:** RC4 (revised)

## Context

CTO محترم پیشنهاد داد:
> «Multi-Tenant این دیگر نباید RC5 باشد. این باید قبل از نصب اولین نسخه در کارخانه تمام شود. چون بعداً مهاجرتش دردناک است.»

من ابتدا مخالفت کردم (نقض Complexity Budget). CTO پاسخ داد:
> «من نمی‌گویم امروز Multi-Tenant را فعال کند. من می‌گویم: از امروز هیچ چیزی نباید فرض کند فقط یک کارخانه وجود دارد. مثلاً WorkOrder ← factoryId. اگر این ستون از الان وجود داشته باشد، بعداً مهاجرت راحت‌تر می‌شود. ولی اگر بعداً بخواهد ۵۰ جدول را تغییر دهد، خیلی سخت می‌شود.»

این توضیح، تفاوت اصلی را روشن کرد:
- **من مخالف پیاده‌سازی زودرس بودم** ← CTO هم مخالف بود.
- **CTO موافق آماده‌سازی schema زودرس بود** ← من هم موافقم.

پس **اختلاف حل شد**. این ADR نسخه بازنگری‌شده است.

## Decision (پذیرفته‌شده توسط هر دو طرف)

**دو فاز جدا:**

### فاز ۱: Schema Multi-Tenant Ready (در RC5 — آماده‌سازی)
- اضافه شدن ستون `tenant_id` به همه جداول اصلی
- `tenant_id` در session context ست می‌شود
- **RLS policies هنوز فعال نیستند** (ولی آماده فعال‌سازی هستند)
- کد Domain Model از همان اول tenant-aware طراحی می‌شود

### فاز ۲: Multi-Tenant Activation (در RC6 — فعال‌سازی)
- فعال‌سازی RLS policies با `tenant_id`
- UI برای switch بین tenant‌ها
- User-tenant mapping
- Audit logs per tenant

## Why Two Phases?

### چرا Schema Ready در RC5؟ (موافقت با CTO)
1. **اجتناب از مهاجرت دردناک ۵۰ جدول** — اگر از اول tenant_id نباشد، اضافه کردنش بعداً سخت است.
2. **Domain Model از اول tenant-aware** — بهتر از retrofit بعدی.
3. **هزینه کم** — فقط یک ستون + default value.

### چرا Activation در RC6؟ (موافقت با GLM)
1. **نصب اول single-tenant است** — فعال‌سازی RLS بدون tenant دوم، overhead بدون value.
2. **Complexity Budget** — قوانین tenant isolation واقعی، نیاز به تست multi-tenant واقعی دارند.
3. **تمرکز RC5 بر Rule Engine** — مهم‌تر از multi-tenant activation.

## Implementation Plan

### RC5-Q1: Schema Ready
```sql
-- همه جداول اصلی
ALTER TABLE work_orders ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE assets ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE app_users ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE cartable_items ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'default';
-- ... (حدود ۳۰ جدول اصلی)

-- Index
CREATE INDEX idx_work_orders_tenant ON work_orders (tenant_id);
-- ...

-- Session context helper
CREATE OR REPLACE FUNCTION app_current_tenant_id()
RETURNS TEXT LANGUAGE sql STABLE AS $$
  SELECT COALESCE(current_setting('app.tenant_id', true), 'default');
$$;
```

### RC5-Q2: Domain Awareness
- AggregateSnapshot شامل `tenantId`
- Repository interface شامل `tenantId` در query filters
- DI Container شامل `TenantContext` service

### RC6-Q1: Activation
```sql
-- فعال‌سازی RLS
ALTER TABLE work_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY work_orders_tenant_isolation ON work_orders
  FOR ALL TO newray_app
  USING (tenant_id = app_current_tenant_id());
```

## Concrete Plan

| فاز | کار | وضعیت |
|---|---|---|
| RC4 (الان) | Domain Model، Repository، Event Bus، DI | ✅ |
| RC5-Q1 | Rule Engine (اولویت CTO) | 📋 |
| RC5-Q1 | **Schema Multi-Tenant Ready** (tenant_id به همه جداول) | 📋 |
| RC5-Q2 | Domain tenant-aware (snapshot, repo, queries) | 📋 |
| RC5-Q2 | Coverage به ۷۰٪ واقعی | 📋 |
| RC6-Q1 | **Multi-Tenant Activation** (RLS + policies) | 📋 |
| RC6-Q2 | نصب در کارخانه اول (single-tenant در عمل) | 📋 |
| RC7+ | نصب در کارخانه دوم (multi-tenant واقعی) | 📋 |

## Consequences

### مثبت:
- اجتناب از مهاجرت دردناک schema (CTO's concern حل شد).
- Domain Model از اول tenant-aware طراحی می‌شود.
- فعال‌سازی در RC6 فقط policy‌ها هستند، نه schema change.

### منفی:
- هر aggregate باید tenantId داشته باشد (boilerplate).
- تست‌ها باید tenant-aware باشند.

## Reference to Discussion

> **CTO (نسخه ۱):** «Multi-Tenant باید قبل از نصب اول تمام شود.»
>
> **GLM (نسخه ۱):** «مخالفم — نقض Complexity Budget است.»
>
> **CTO (نسخه ۲):** «من نمی‌گویم فعال کن. می‌گویم schema را آماده کن. اگر منظور GLM هم همین باشد، دیگر اختلافی نداریم.»
>
> **GLM (نسخه ۲):** «موافقم. این ADR بازنگری شد: Schema Ready در RC5، Activation در RC6.»

این بحث نشان‌دهنده ارزش **مخالفت مستدل** است — همان چیزی که CTO درخواست کرد. نتیجه، تصمیم بهتری شد.

## References

- Constitution اصل ۷ (Complexity Budget)
- Constitution اصل ۱۰ (قابلیت حذف)
- Saul Kripke: "Worse is Better"
- CTO's revised suggestion: schema-ready approach
