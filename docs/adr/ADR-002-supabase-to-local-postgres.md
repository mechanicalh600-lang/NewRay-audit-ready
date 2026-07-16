# ADR-002: مهاجرت از Supabase به PostgreSQL محلی

**Status:** Accepted
**Date:** RC0

## Context

پروژه NewRay قبلاً روی Supabase (SaaS) بود. مشتری خواستار self-hosted بود.

## Decision

مهاجرت به PostgreSQL محلی با همان schema، حفظ API‌های سازگار با Supabase (REST، Auth، Storage).

## Reasons

1. **مستقل از سرویس ابری:** مشتری ایرانی نمی‌تواند به Supabase تکیه کند (تحریم، قطعی).
2. **کنترل کامل:** backup، tuning، security policy در دست مشتری.
3. **هزینه:** Supabase برای داده زیاد گران است؛ PostgreSQL محلی رایگان.
4. **همان schema:** مهاجرت بدون تغییر application code (چون Supabase خودش PostgreSQL است).

## Implementation

- ساخت `scripts/local-api-server.mjs` که REST API سازگار با Supabase را روی پورت 3000 ارائه می‌دهد.
- حفظ `/rest/v1/`, `/auth/v1/`, `/storage/v1/` endpoints.
- RLS policies مستقیماً در PostgreSQL محلی.
- `apiClient.ts` بدون تغییر (فقط URL تغییر کرد).

## Consequences

### مثبت:
- استقلال کامل.
- بدون وابستگی به سرویس خارجی.
- هزینه صفر.

### منفی:
- مسئولیت backup/restore روی مشتری.
- نیاز به monitoring خودکار.
- پیچیدگی setup اولیه (اما با `npm run db:setup` خودکارسازی شده).
