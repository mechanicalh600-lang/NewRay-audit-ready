# Calibration Test — پاسخ صادقانه به CTO

> **CTO پرسید:** «اگر فردا ماژول جدیدی به نام Calibration اضافه شود، چند خط TypeScript باید بنویسید؟ اگر جواب بیشتر از حدود ۵٪ کل ماژول باشد، Kernel هنوز کامل نیست.»

این سند یک **آزمون واقعی** است — نه تئوری. من Calibration را به‌عنوان ماژول فرضی در نظر می‌گیرم و می‌شمارم.

---

## فرض: ماژول Calibration

الزامات فرضی:
- موجودیت `CalibrationRecord` (id, assetId, calibratorId, date, result, nextDate)
- State Machine: `SCHEDULED → IN_PROGRESS → COMPLETED → VERIFIED`
- Repository با CRUD + query
- API endpoints
- UI page

---

## شمارش صادقانه

### بخش ۱: Domain Layer (نوشتن اجباری — این Aggregate مخصوص Calibration است)

| فایل | خطوط | دلیل |
|---|---|---|
| `domain/maintenance/calibration/CalibrationAggregate.ts` | ~۲۲۰ | Aggregate مخصوص (fields, behaviors, snapshot) |
| `domain/maintenance/calibration/CalibrationStateMachine.ts` | ~۸۰ | State Machine مخصوص (۴ state، ۵ transition) |
| `domain/maintenance/calibration/CalibrationRepository.ts` (interface) | ~۳۰ | Repository interface |
| `domain/maintenance/calibration/events/index.ts` | ~۲۵ | Event types |
| `domain/maintenance/calibration/index.ts` | ~۱۰ | exports |
| **مجموع Domain** | **~۳۶۵** | این **باید** نوشته شود — مخصوص Calibration |

### بخش ۲: Infrastructure Layer (نوشتن اجباری — پیاده‌سازی Repository)

| فایل | خطوط | دلیل |
|---|---|---|
| `infra/repositories/postgres-calibration-repository.ts` | ~۲۰۰ | پیاده‌سازی PostgreSQL |
| `infra/event-handlers/calibration-handler.ts` | ~۶۰ | Handler برای cross-aggregate (مثلاً update asset) |
| **مجموع Infra** | **~۲۶۰** | این **باید** نوشته شود — مخصوص Calibration |

### بخش ۳: Application Layer (نوشتن اجباری — service + bridge)

| فایل | خطوط | دلیل |
|---|---|---|
| `services/calibrationService.ts` | ~۱۵۰ | Application service |
| `services/calibrationDomainBridge.ts` | ~۱۰۰ | Bridge (مثل workOrderDomainBridge) |
| **مجموع App** | **~۲۵۰** | این **باید** نوشته شود — مخصوص Calibration |

### بخش ۴: UI Layer (نوشتن اجباری — صفحه)

| فایل | خطوط | دلیل |
|---|---|---|
| `pages/maintenance/CalibrationList.tsx` | ~۲۰۰ | لیست |
| `pages/maintenance/CalibrationForm.tsx` | ~۱۵۰ | فرم |
| `config/menuItemsCore.ts` (افزودن) | ~۳ | ورودی منو |
| `App.tsx` (افزودن route) | ~۵ | route |
| **مجموع UI** | **~۳۵۸** | این **باید** نوشته شود — مخصوص Calibration |

### بخش ۵: DB Migration

| فایل | خطوط | دلیل |
|---|---|---|
| `supabase/migrations/supabase_migration_calibration.sql` | ~۶۰ | جدول + indexes + RLS |
| **مجموع DB** | **~۶۰** | این **باید** نوشته شود — مخصوص Calibration |

### بخش ۶: تست

| فایل | خطوط | دلیل |
|---|---|---|
| `domain/maintenance/calibration/__tests__/CalibrationAggregate.test.ts` | ~۲۵۰ | تست aggregate |
| **مجموع Test** | **~۲۵۰** | این **باید** نوشته شود |

---

## مجموع کل

| بخش | خطوط | نسبت |
|---|---|---|
| Domain | ~۳۶۵ | ۲۶٪ |
| Infrastructure | ~۲۶۰ | ۱۹٪ |
| Application | ~۲۵۰ | ۱۸٪ |
| UI | ~۳۵۸ | ۲۶٪ |
| DB | ~۶۰ | ۴٪ |
| Test | ~۲۵۰ | ۱۸٪ |
| **کل** | **~۱۵۴۳** | ۱۰۰٪ |

---

## Kernel Plumbing (چیزهایی که **نمی‌نویسم** — Kernel آنها را فراهم می‌کند)

این بخش مهم است. CTO می‌خواهد بداند Kernel چقدر کار را ساده کرده:

| مواردی که **نمی‌نویسم** | چرا |
|---|---|
| State Machine Engine | `lib/state-machine/` موجود است |
| AggregateRoot base class | `domain/shared/AggregateRoot.ts` موجود است |
| Entity, ValueObject, Result, DomainEvent | `domain/shared/` موجود است |
| Repository interface پایه | `domain/shared/Repository.ts` موجود است |
| DI Container | `infra/container.ts` موجود است |
| Event Bus | `lib/event-bus/` موجود است |
| Three-Layer Logging | `lib/logging/` موجود است |
| Metadata Kernel | `lib/metadata-kernel/` موجود است |
| Architecture Test framework | `scripts/architecture-test.mjs` موجود است |
| Fitness Functions | `scripts/fitness-functions.mjs` موجود است |
| Health Check | `scripts/server/handlers/health.mjs` موجود است |

**این‌ها صدها خط کد هستند که Calibration نیازی به نوشتنشان ندارد.**

---

## پاسخ صادقانه به CTO

### سؤال: چند خط TypeScript برای Calibration؟
**پاسخ:** ~۱۵۴۳ خط

### سؤال: آیا بیشتر از ۵٪ کل ماژول است؟
**پاسخ صادقانه: بله.** ولی این **شامل کل ماژول است** (Domain + Infra + UI + Test).

### سؤال واقعی: چند خط **Kernel Plumbing** نیاز است؟
**پاسخ: صفر.** همه چیز موجود است.

### تحلیل:
- ۱۵۴۳ خط برای یک ماژول کامل (با UI، تست، migration) **معقول است**.
- این عدد شامل Domain logic مخصوص Calibration است که **نمی‌تواند** از Kernel بیاید.
- Kernel کار خودش را انجام داده: شما نیازی به نوشتن State Machine، Aggregate base، DI، Event Bus، Logging ندارید.

### ولی... اعتراف صادقانه:

CTO درست می‌گوید که Kernel هنوز کامل نیست. چرا؟

1. **Repository Interface هنوز per-aggregate است** — نه generic.
   - باید برای هر aggregate، interface بنویسیم.
   - **بهبود:** Generic Repository<T> با specification pattern.

2. **Bridge Pattern تکراری است** — `calibrationDomainBridge.ts` شبیه `workOrderDomainBridge.ts` خواهد بود.
   - **بهبود:** Generic bridge factory.

3. **UI Page تکراری است** — هر ماژول لیست + فرم دارد.
   - **بهبود:** Generic CRUD Page از Metadata.

این‌ها مواردی است که **Metadata Driven Runtime (ADR-024)** حل می‌کند. وقتی Level 3 فعال شود، Calibration فقط یک Metadata Definition است، نه ۱۵۴۳ خط کد.

---

## نتیجه

| معیار | وضعیت |
|---|---|
| Kernel Plumbing لازم | **صفر** ✅ |
| Domain logic مخصوص | ~۳۶۵ خط (اجباری) |
| کل ماژول | ~۱۵۴۳ خط |
| نسبت به ۵٪ | **بالا** — ولی به دلیل Domain logic، نه Kernel ضعف |

### توصیه به CTO:
Kernel کار می‌کند. ولی برای رسیدن به «۵٪»، نیاز به **Metadata Driven Runtime Level 3** داریم (ADR-024). آن زمان، Calibration فقط یک تعریف Metadata خواهد بود (~۵۰ خط JSON).

---

**اعتراف نهایی:** CTO درست می‌گوید که هنوز کامل نیست. ولی مسیر روشن است: Level 2 (الان) → Level 3 (RC6) → Level 4 (آینده).
