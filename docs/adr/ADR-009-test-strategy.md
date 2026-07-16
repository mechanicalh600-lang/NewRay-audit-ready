# ADR-009: استراتژی تست — Unit + Architecture + Coverage

**Status:** Accepted
**Date:** RC4

## Context

CTO دو نقد مهم کرد:
1. «۳۵ تست ≠ ۱۵٪ coverage. باید با ابزار اندازه‌گیری شود.»
2. «الان وقتش است که NewRay یک Architecture Test Suite داشته باشد. نه Unit Test. نه Integration Test. بلکه تست معماری.»

## Decision

سه لایه تست:

### ۱. Unit Tests (موجود — Vitest)
- تست توابع و کلاس‌ها به‌صورت ایزوله.
- Coverage با v8 provider.
- هدف: ۷۰٪ روی کد معماری جدید.

### ۲. Architecture Tests (جدید — این فاز)
- بررسی **قوانین معماری**، نه رفتار کد.
- جلوگیری از فرسایش معماری.
- مثلاً: «هیچ ماژول UI نباید Repository را مستقیم صدا بزند.»

### ۳. Integration Tests (آینده — RC5)
- تست flow کامل با DB واقعی.
- Smoke tests.

## Architecture Tests — چه چیزهایی بررسی می‌شوند؟

| قانون | چک | چرا |
|---|---|---|
| Domain نباید به React وابسته باشد | `domain/` نباید import از `react` | Domain باید pure باشد |
| Domain نباید DB را بشناسد | `domain/` نباید import از `pg` یا `supabase` | Domain به infra وابسته نباشد |
| UI نباید Repository مستقیم صدا بزند | `pages/` نباید import از `domain/shared/Repository` | باید از service استفاده کند |
| Service نباید Component را بشناسد | `services/` نباید import از `components/` | جداسازی لایه‌ها |
| Aggregate نباید مستقیم DB را صدا بزند | `domain/work-order/` نباید import از `lib/rayApi` | Aggregate از infra جدا |
| State Machine مستقل است | `lib/state-machine/` نباید import از `domain/` یا `services/` | reuse-pable |
| Event Bus نباید به React وابسته باشد | `lib/event-bus/` نباید import از `react` | backend هم قابل استفاده |
| Logging نباید به UI وابسته باشد | `lib/logging/` نباید import از `components/` | backend هم قابل استفاده |

## Implementation

`scripts/architecture-test.mjs` — یک اسکریپت Node.js که با regex و AST checking، import‌های هر فایل را بررسی می‌کند.

## Coverage — اعتراف صادقانه

CTO درست گفت: «Coverage تخمینی، coverage حساب نمی‌شود.»

### وضعیت فعلی:
- v8 provider در `vitest.config.ts` تنظیم شده.
- اما در sandbox محلی، نصب `@vitest/coverage-v8` و وابستگی‌های آن (`@ampproject/remapping`, `@jridgewell/trace-mapping`, ...) به‌دلیل محدودیت شبکه کامل نبود.
- به‌جای آن، `scripts/estimate-coverage.mjs` نوشتیم که نسبت خطوط تست/کد را می‌سنجد.

### این چه معنایی دارد؟
- **تخمین ۸۲٪** فقط سیگنال می‌دهد، نه عدد دقیق.
- وقتی کاربر روی سیستم خود `npm install` اجرا کند، `@vitest/coverage-v8` کامل نصب می‌شود.
- سپس `npx vitest run --coverage` عدد واقعی را می‌دهد.

### تعهد:
- در RC5، coverage واقعی با v8 اجرا و گزارش می‌شود.
- threshold در `vitest.config.ts` از ۵۰/۴۰/۴۵/۵۰ به ۷۰/۶۰/۶۵/۷۰ ارتقا می‌یابد.

## Consequences

### مثبت:
- تست معماری جلوگیری از فرسایش.
- coverage قابل اندازه‌گیری (هرچند فعلاً تخمین).

### منفی:
- نیاز به نگهداری قوانین معماری.
- در sandbox، coverage دقیق در دسترس نیست.

## Future

- CI pipeline با coverage check.
- Architecture tests در pre-commit hook.
- اضافه کردن قوانین جدید با هر ADR.
