# ADR-024: Metadata Driven Runtime — از Passive Metadata به Active Generation

**Status:** Accepted (Vision — پیاده‌سازی در RC6+)
**Date:** RC4 Phase 5

## Context

CTO گفت:
> «الان Registry و Kernel وجود دارد. اما هنوز Metadata منفعل است. من مرحله بعد را پیشنهاد می‌کنم. Metadata باید بتواند خودش سیستم را بسازد. یعنی Form، Workflow، Permission، Report، Dashboard — همه از Metadata تولید شوند. آن روز معماری واقعاً Metadata Driven خواهد شد.»

## Decision

**معماری Metadata Driven:** همه artifact‌های سیستم از Metadata تولید می‌شوند، نه hardcoded.

## Maturity Model

### Level 0: Hardcoded (شروع پروژه)
- همه چیز در کد.
- تغییر = developer + deploy.

### Level 1: Configurable (RC2-RC3)
- پیکربندی در DB (مثلاً workflow definitions).
- ولی UI و logic hardcoded.

### Level 2: Dynamic (RC4 — فعلی)
- Form‌های پویا، Report‌های پویا.
- Metadata Kernel مدیریت versioning.
- ولی Permission و Dashboard هنوز hardcoded.

### Level 3: Metadata Driven (هدف RC6)
- همه artifact‌ها از Metadata تولید می‌شوند.
- UI از Form Metadata render می‌شود.
- Workflow از Metadata اجرا می‌شود.
- Permission از Metadata محاسبه می‌شود.
- Report از Metadata query می‌سازد.
- Dashboard از Metadata layout می‌سازد.

### Level 4: Self-Describing (آینده دور)
- سیستم می‌تواند خودش Metadata جدید پیشنهاد دهد (با AI یا pattern detection).
- مثلاً: «شما ۵۰۰ WO با الگوی مشابه دارید — می‌خواهید Rule بسازید؟»

## Artifacts از Metadata

### ۱. Form (موجود — Level 2)
```typescript
// Metadata: form_definition
{
  key: 'work_order_form',
  version: '2.0.0',
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'priority', type: 'select', options: ['LOW', 'MEDIUM', 'HIGH'] },
    { name: 'asset', type: 'lookup', table: 'assets' },
  ],
}

// Runtime: DynamicFormRenderer از Metadata render می‌کند.
```

### ۲. Workflow (موجود — Level 2)
```typescript
// Metadata: workflow_definition
{
  key: 'work_order_workflow',
  steps: [
    { id: 'draft', actions: ['submit'] },
    { id: 'approved', actions: ['assign', 'reject'] },
  ],
}

// Runtime: WorkflowEngine از Metadata اجرا می‌کند.
```

### ۳. Permission (هدف RC6 — Level 3)
```typescript
// Metadata: permission_definition
{
  key: 'work_order_permissions',
  rules: [
    { role: 'TECHNICIAN', action: 'CREATE', allow: true },
    { role: 'TECHNICIAN', action: 'DELETE', allow: false },
    { role: 'MANAGER', action: 'APPROVE', 
      condition: 'work_order.priority != "CRITICAL"' },
  ],
}

// Runtime: AccessControl از Metadata محاسبه می‌کند.
// فعلاً: permissionCatalog.ts hardcoded است.
```

### ۴. Report (موجود — Level 2)
```typescript
// Metadata: report_definition
{
  key: 'monthly_kpi_report',
  query: 'SELECT ...',
  columns: [...],
  filters: [...],
}

// Runtime: DynamicReportRuntime از Metadata اجرا می‌کند.
```

### ۵. Dashboard (هدف RC6 — Level 3)
```typescript
// Metadata: dashboard_definition
{
  key: 'maintenance_dashboard',
  layout: [
    { widget: 'kpi_card', metric: 'open_work_orders', position: { x: 0, y: 0 } },
    { widget: 'chart', type: 'line', data: 'wo_trend_30d', position: { x: 1, y: 0 } },
  ],
}

// Runtime: DashboardRenderer از Metadata render می‌کند.
// فعلاً: Dashboard.tsx hardcoded است.
```

### ۶. Navigation/Menu (هدف RC6 — Level 3)
```typescript
// Metadata: navigation_definition
{
  menus: [
    { id: 'maintenance', title: 'مدیریت نت', icon: 'Wrench', 
      permission: 'maintenance.view' },
  ],
}

// Runtime: Layout از Metadata menu را build می‌کند.
// فعلاً: menuItemsCore.ts hardcoded است.
```

## Implementation Strategy

### مرحله ۱ (RC5): Form & Workflow (تکمیل Level 2)
- Migration کامل hardcoded form‌ها به Metadata.
- Migration workflow definitions به Metadata Kernel.

### مرحله ۲ (RC6-Q1): Permission Metadata
- ساخت `permission_definition` در Metadata Kernel.
- Refactor `accessControl.ts` برای استفاده از Metadata.
- Admin UI برای مدیریت permission.

### مرحله ۳ (RC6-Q2): Dashboard Metadata
- ساخت `dashboard_definition` در Metadata Kernel.
- ساخت `DashboardRenderer` component.
- Migration Dashboard.tsx به metadata-driven.

### مرحله ۴ (RC7): Navigation Metadata
- ساخت `navigation_definition`.
- Migration `menuItemsCore.ts` به Metadata.
- Admin UI برای مدیریت menu.

### مرحله ۵ (RC7+): Self-Describing (Level 4)
- Pattern detection روی داده‌ها.
- پیشنهاد Rule/Metadata به admin.

## Consequences

### مثبت:
- تغییر بدون deploy.
- مدیر کارخانه می‌تواند سیستم را configure کند.
- Multi-tenant: هر tenant می‌تواند Metadata خودش را داشته باشد.
- Auditable: همه تغییرات در Metadata versioning.

### منفی:
- پیچیدگی زیاد.
- Performance: render از Metadata کند‌تر از hardcoded.
- Debugging سخت‌تر (نه همه در کد).

### Mitigation Performance:
- Cache کردن Metadata در memory.
- Pre-compile Metadata به کد در build time (اختیاری برای production).

## Trade-off: Hardcoded vs Metadata Driven

| معیار | Hardcoded | Metadata Driven |
|---|---|---|
| سرعت توسعه | سریع | کندتر |
| انعطاف‌پذیری | کم | زیاد |
| Performance | عالی | خوب (با cache) |
| تغییر بدون deploy | نه | بله |
| Multi-tenant | سخت | طبیعی |
| Debugging | آسان | سخت‌تر |
| Auditable | نه (git history) | بله (versioned) |

## Vision

CTO گفت: «اگر این موتور خوب ساخته شود، NewRay از CMMS به Platform تبدیل می‌شود.»

**Platform** یعنی:
- مشتری می‌تواند بدون developer سیستم را customize کند.
- هر کارخانه می‌تواند Metadata خودش را داشته باشد.
- NewRay فقط **موتور** را می‌فروشد، نه solution.

این همان تفاوت **Salesforce** (platform) با **سایر CRM**ها (application) است.

## Tool Independence (اصل ۱۱)

این طراحی مبتنی بر:
- **Salesforce** Metadata API (الهام بخش)
- **SAP** Customizing (metadata-driven)
- **Microsoft Dynamics** (metadata-driven)

طراحی مستقل از ابزار است.

## References

- Constitution اصل ۵ (Metadata منبع حقیقت)
- Constitution اصل ۷ (Complexity Budget — برای کنترل پیچیدگی migration)
- Salesforce Metadata API
- ADR-006 (Metadata Kernel)
- ADR-018 (Rule Engine — خودش یک Metadata Driven feature است)
