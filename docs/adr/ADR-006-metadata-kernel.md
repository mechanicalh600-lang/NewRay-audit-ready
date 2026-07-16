# ADR-006: Metadata Kernel (هشت مسئولیت)

**Status:** Accepted
**Date:** RC4

## Context

CTO گفت: «الان Registry است، Kernel نیست. فرقش چیست؟ Registry فقط Lookup می‌تواند. اما Kernel باید بتواند Register/Resolve/Version/Dependency/Validation/Migration/Lifecycle را هم مدیریت کند.»

و در بازخورد بعدی: «یک مسئولیت دیگر هم اضافه می‌کنم: Discovery.»

## Decision

ساخت `lib/metadata-kernel/` با **هشت مسئولیت**:

1. **Register** — ثبت یک Metadata Definition با نسخه
2. **Resolve** — یافتن نسخه فعال برای کلید
3. **Version** — append-only versioning (SemVer)
4. **Dependency** — گراف وابستگی + cycle detection
5. **Validation** — schema validation هنگام register
6. **Migration** — tracking migration‌های schema
7. **Lifecycle** — Draft → Published → Deprecated → Archived
8. **Discovery** — جستجوی پیشرفته با معیار (پیشنهاد CTO)

## Reasons

### چرا نه صرفاً Registry؟
Registry فقط lookup می‌کند. Kernel باید **همه چرخه حیات** metadata را مدیریت کند. بدون Kernel:
- Versioning در کد پخش می‌شود.
- Dependency بین Form/Workflow/Rule بررسی نمی‌شود.
- Compatibility (نکته ۶ CTO) قابل اجرا نیست.

### چرا Discovery اضافه شد؟
CTO گفت: «هر موتور بتواند Metadata مربوط به خودش را خودش پیدا کند.»

مثلاً:
- Workflow Engine: «فرم‌هایی که به من وابسته‌اند کدام‌اند؟» → `discover({ dependsOn: 'my_workflow_key' })`
- Form Engine: «workflow‌های فعال برای module=maintenance کدام‌اند؟» → `discover({ component: 'workflow', lifecycle: 'PUBLISHED', metadataMatch: { module: 'maintenance' } })`

## Implementation

```typescript
const kernel = new MetadataKernel();

// Register
kernel.register({
  key: 'work_order_form',
  component: 'form',
  version: parseSemVer('5.0.0'),
  schema: { fields: [...] },
  dependencies: [{ component: 'workflow', key: 'wo_workflow', minVersion: parseSemVer('2.0.0') }],
});

// Compatibility check قبل از publish
const result = kernel.publish('work_order_form', parseSemVer('5.0.0'), { publishedBy: 'admin' });
if (!result.ok) {
  console.log(result.conflicts); // لیست ناسازگاری‌ها
}

// Discovery
const dependentForms = kernel.registry.discoverDependents('wo_workflow');
const publishedForms = kernel.registry.discover({ component: 'form', lifecycle: 'PUBLISHED' });
const criticalForms = kernel.registry.discoverByTag('critical');
```

## Compatibility Matrix

قبل از publish یک نسخه جدید، Kernel بررسی می‌کند:
1. آیا وابسته‌های فعال با این نسخه سازگارند؟
2. آیا کسی به من وابسته است که نسخه فعلی‌اش با این نسخه جدید breaking داشته باشد؟

اگر ناسازگاری باشد، publish رد می‌شود با پیام دقیق.

## Consequences

### مثبت:
- همه metadata در یک مکان.
- جلوگیری از publish نسخه ناسازگار.
- Discovery برای موتورها.

### منفی:
- پیچیدگی اولیه.
- نیاز به ثبت همه metadata در Kernel (نه hardcoded).

## Future

- Persist Kernel state در DB (الان in-memory).
- Hot-reload بدون restart.
- Multi-tenant Kernel (هر tenant، Kernel خودش).
