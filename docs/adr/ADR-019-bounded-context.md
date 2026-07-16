# ADR-019: Bounded Context — مشخص کردن مرزهای دامنه

**Status:** Accepted (Design — پیاده‌سازی تدریجی)
**Date:** RC4 Phase 5

## Context

CTO گفت:
> «الان WorkOrder و Asset دارید. به نظر من وقت آن رسیده که Bounded Contextها را مشخص کنید. مثلاً Maintenance، Inventory، Procurement، Workflow، Reporting، Master Data. هر Context باید مالک داده خودش باشد. این یکی از بزرگ‌ترین قدم‌ها برای جلوگیری از God System است.»

## Decision

مشخص کردن **۶ Bounded Context**:

| Context | مسئولیت | Aggregate‌ها |
|---|---|---|
| **Maintenance** | نگهداری و تعمیرات | WorkOrder, PMPlan, Failure, Inspection |
| **Inventory** | مدیریت موجودی | InventoryItem, StockMovement, Warehouse |
| **Procurement** | تأمین و خرید | PurchaseRequest, PartRequest, Supplier |
| **Workflow** | گردش کار و کارتابل | CartableItem, WorkflowDefinition, WorkflowHistory |
| **Reporting** | گزارش‌های پویا | ReportDefinition, ReportRecord, ReportTemplate |
| **Master Data** | داده‌های پایه | Asset, Personnel, AssetCategory, Unit |

## Context Map (ارتباط بین Contextها)

```
┌─────────────────────────────────────────────────────────────┐
│  Master Data Context                                        │
│  (Asset, Personnel, Unit, Category)                         │
└──────┬──────────────────────────────────────────────┬───────┘
       │ Shared Kernel (read-only references)         │
       ↓                                              ↓
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│  Maintenance     │  │  Inventory       │  │  Procurement     │
│  (WorkOrder,     │  │  (Item,          │  │  (Purchase,      │
│   PMPlan,        │  │   Movement,      │  │   PartRequest,   │
│   Failure)       │  │   Warehouse)     │  │   Supplier)      │
└────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘
         │                     │                      │
         │ Domain Events       │ Domain Events        │ Domain Events
         ↓                     ↓                      ↓
┌──────────────────────────────────────────────────────────────┐
│  Workflow Context (Cartable, Workflow)                        │
│  - همه Context‌ها از طریق Event به Workflow متصل می‌شوند       │
└──────────────────────────────────────────────────────────────┘
                              ↓
┌──────────────────────────────────────────────────────────────┐
│  Reporting Context                                            │
│  - Read-only access به همه Context‌ها                         │
│  - Materialized views برای performance                        │
└──────────────────────────────────────────────────────────────┘
```

## Patterns برای ارتباط

### ۱. Shared Kernel (Master Data)
- Master Data Context مالک Asset، Personnel، Unit است.
- بقیه Context‌ها فقط **read** می‌کنند (نه write).
- ارتباط با ID (نه object reference).

### ۲. Domain Events (Cross-Context)
- وقتی WorkOrder کامل می‌شود (Maintenance)، Inventory ممکن است کاهش یابد (قطعه مصرف شد).
- این فقط از طریق Event Bus:
  ```
  WorkOrder.completed { partsUsed: [...] }
    → Inventory Consumer
      → inventory.decreaseStock(itemId, qty)
  ```

### ۳. Anti-Corruption Layer (ACL)
- اگر یک Context نیاز به داده Context دیگر با فرمت متفاوت دارد، ACL ترجمه می‌کند.
- مثلاً Reporting Context ممکن است داده‌ها را به شکل denormalized بخواهد.

### ۴. Conformist (Reporting → Others)
- Reporting Context به schema بقیه Context‌ها وابسته است (conformist).
- اگر schema بقیه تغییر کرد، Reporting هم باید به‌روز شود.

## Implementation Strategy

### مرحله ۱ (RC5): ساختار پوشه‌بندی
```
domain/
├── shared/                    # Shared Kernel (Entity, VO, Result, Event)
├── maintenance/               # Maintenance Context
│   ├── work-order/
│   ├── pm-plan/
│   ├── failure/
│   └── inspection/
├── inventory/                 # Inventory Context
│   ├── item/
│   ├── stock-movement/
│   └── warehouse/
├── procurement/              # Procurement Context
│   ├── purchase-request/
│   ├── part-request/
│   └── supplier/
├── workflow/                  # Workflow Context
│   ├── cartable-item/
│   └── workflow-definition/
├── reporting/                # Reporting Context
│   ├── report-definition/
│   └── report-record/
└── master-data/              # Master Data Context
    ├── asset/
    ├── personnel/
    └── unit/
```

### مرحله ۲ (RC5-Q2): انتقال Aggregate‌ها
- WorkOrder → `domain/maintenance/work-order/`
- Asset → `domain/master-data/asset/`
- هر Context مالک data و logic خودش.

### مرحله ۳ (RC6): Separation در DB
- هر Context schema جدا (مثلاً `maintenance.work_orders`، `inventory.items`).
- Cross-context joins فقط از طریق Read Model (Reporting).

### مرحله ۴ (RC7+): Microservices (اختیاری)
- اگر scale نیاز بود، هر Context می‌تواند سرویس جدا شود.
- الان (RC4) **یک مونولیت با context‌های جدا** — Monolith First.

## Rules

### Rule ۱: هر Context مالک داده خودش است
- WorkOrder فقط در Maintenance Context تغییر می‌کند.
- Inventory فقط در Inventory Context تغییر می‌کند.
- بقیه فقط می‌خوانند (یا از طریق Event تغییر می‌دهند).

### Rule ۲: ارتباط فقط از طریق Event
- هیچ Context‌ای مستقیم Aggregate Context دیگر را تغییر نمی‌دهد.
- همه cross-context effects از طریق Domain Events.

### Rule ۳: Read Model برای Reporting
- Reporting Context نباید مستقیم به جداول transactional دسترسی داشته باشد.
- از Materialized Views یا Read Model projections استفاده کند.

### Rule ۴: Naming
- هر Context namespace خودش را دارد.
- مثلاً `Maintenance.WorkOrder`، `Inventory.Item`.

## Consequences

### مثبت:
- جلوگیری از God System.
- هر Context قابل توسعه مستقل.
- تیم می‌تواند به Context‌های جدا تقسیم شود.
- در آینده microservices-ready.

### منفی:
- پیچیدگی اولیه (پوشه‌بندی، event flow).
- نیاز به طراحی careful برای event contracts.
- ممکن است JOIN‌های ساده، به Event flows پیچیده تبدیل شوند.

## Anti-Pattern: God System

**God System** یعنی:
- همه aggregate‌ها به هم وابسته‌اند.
- تغییر در یک aggregate، ۲۰ فایل دیگر را می‌شکند.
- هیچ مرز واضحی وجود ندارد.

**بدون Bounded Context،** NewRay در ۲ سال به God System تبدیل می‌شود.

## Tool Independence (اصل ۱۱)

این طراحی مبتنی بر:
- **Eric Evans** "Domain-Driven Design" — Bounded Context concept
- **Vaughn Vernon** "Implementing Domain-Driven Design"
- **Sam Newman** "Monolith to Microservices" — Monolith First pattern

طراحی مستقل از ابزار است چون:
- Bounded Context استاندارد صنعت است
- الگوی Monolith-First شناخته‌شده است
- هر مهندس DDD می‌تواند آن را درک کند

## References

- Constitution اصل ۲ (Aggregate Boundary)
- Constitution اصل ۸ (Dependency Cycle)
- Eric Evans: "Domain-Driven Design"
- Vaughn Vernon: "Implementing Domain-Driven Design"
