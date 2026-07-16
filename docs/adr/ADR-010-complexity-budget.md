# ADR-010: بودجه پیچیدگی — هر قابلیت باید معماری را قوی‌تر کند

**Status:** Accepted
**Date:** RC4

## Context

CTO هشدار مهمی داد:

> «از این به بعد بزرگ‌ترین دشمن رای‌نو باگ نیست. پیچیدگی (Complexity) است.
>
> DDD، State Machine، Metadata Kernel، Event Bus، Rule Engine، Workflow، Dynamic Forms — همه این‌ها فوق‌العاده‌اند. اما اگر هر کدام با سبک خودش رشد کند، دو سال دیگر هیچ‌کس — including خود GLM — نمی‌تواند پروژه را کامل در ذهنش نگه دارد.
>
> از این مرحله به بعد، هر قابلیتی که اضافه می‌شود باید از خودش بپرسد: آیا این قابلیت با هسته معماری هماهنگ است یا فقط یک ویژگی جدید است؟
>
> اگر پاسخ دومی باشد، حتی اگر جذاب باشد، بهتر است فعلاً وارد پروژه نشود.»

## Decision

**اصل بودجه پیچیدگی:** هر قابلیت جدید قبل از پذیرش، باید سه سؤال را پاسخ کند:

### سؤال ۱: آیا این با هسته معماری هماهنگ است؟
هسته معماری فعلی:
- Domain Model (Aggregate/Entity/VO)
- State Machine Engine
- Metadata Kernel
- Three-Layer Logging
- Event Bus (Persistent)

اگر قابلیت جدید با این‌ها هماهنگ نیست (مثلاً نیاز به bypass دارد)، رد شود.

### سؤال ۲: آیا این قابلیت، معماری را قوی‌تر می‌کند یا پیچیده‌تر؟
- **قوی‌تر:** reuse از Kernel، استفاده از Event Bus، aggregate جدید با State Machine.
- **پیچیده‌تر:** یک مکانیزم جدید موازی، یک الگوی متفاوت، یک abstraction اضافی بدون دلیل.

اگر پیچیده‌تر است، رد شود.

### سؤال ۳: آیا ADR قبلی وجود دارد که این را محدود کند؟
اگر بله، اول ADR قبلی را update کن، بعد قابلیت را اضافه کن.

## Examples

### ✅ پذیرفته:
- **Asset Aggregate** — با همان Domain/State Machine pattern. قوی‌تر.
- **Failure Aggregate** — با Event Bus integration. قوی‌تر.
- **Rule Engine** — اگر از Metadata Kernel استفاده کند. قوی‌تر.

### ❌ رد شده:
- **IoT integration** — نیاز به infra جدید (message broker، time-series DB). پیچیده‌تر. RC6+.
- **AI/Predictive Maintenance** — نیاز به ML pipeline جدا. پیچیده‌تر. ۲.۰.
- **Decision Engine** — پیشنهاد CTO ولی پیچیدگی بالا. design doc در RC5، پیاده در ۲.۰.

## Complexity Budget Tracking

هر فاز، یک جدول از پیچیدگی اضافه‌شده:

| فاز | قابلیت اضافه‌شده | پیچیدگی اضافه | هماهنگ با هسته? |
|---|---|---|---|
| RC4 | Domain Model | بالا | ✅ خود هسته |
| RC4 | State Machine | متوسط | ✅ خود هسته |
| RC4 | Metadata Kernel | بالا | ✅ خود هسته |
| RC4 | Three-Layer Logging | متوسط | ✅ خود هسته |
| RC4 | Event Bus Persistent | متوسط | ✅ خود هسته |
| RC5 | Asset/Failure Aggregate | پایین | ✅ reuse الگوی موجود |
| RC5 | Multi-tenancy | بالا | ⚠️ نیاز به design |
| ۱.۰ | Rule Engine | بالا | ⚠️ نیاز به design |

## Consequences

### مثبت:
- جلوگیری از فرسایش معماری.
- حفظ قابلیت نگهداری.
- تمرکز بر عمق، نه وسعت.

### منفی:
- برخی قابلیت‌های جذاب رد می‌شوند.
- نیاز به disciplined review.

## Rule of Thumb

> «معیار موفقیت دیگر 'چند قابلیت اضافه شد' نیست؛ معیار این است که هر قابلیت جدید، معماری را قوی‌تر کند، نه پیچیده‌تر.»
>
> — CTO

اگر این اصل حفظ شود، رای‌نو می‌تواند به چیزی فراتر از یک CMMS تبدیل شود؛ به یک **سکوی توسعه برای نرم‌افزارهای صنعتی**.
