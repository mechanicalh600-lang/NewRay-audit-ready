# ADR-001: PostgreSQL به‌جای SQL Server

**Status:** Accepted
**Date:** RC0

## Context

انتخاب دیتابیس برای یک CMMS صنعتی تصمیم بلندمدت است. گزینه‌های اصلی:
- Microsoft SQL Server
- PostgreSQL
- MySQL
- Oracle

## Decision

**PostgreSQL 16+** را انتخاب کردیم.

## Reasons

1. **مجوز آزاد:** PostgreSQL کاملاً open-source است. SQL Server نیاز به license پولی دارد (per-core).
2. **پشتیبانی از JSONB:** برای فرم‌های پویا و dynamic schema، JSONB بسیار قدرتمند است (با GIN index).
3. **RLS (Row Level Security):** برای multi-tenant و per-user policies، RLS در PostgreSQL در سطح دیتابیس است.
4. **LISTEN/NOTIFY:** برای Event Bus cross-process بدون نیاز به Kafka.
5. **Supabase compatibility:** پروژه قبلاً روی Supabase بود که خودش PostgreSQL است. مهاجرت بدون تغییر schema.
6. **اکوسیستم:** pg، Prisma، Drizzle — همه پشتیبانی عالی.
7. **EXTENSIONS:** `pg_trgm` برای جستجوی فازی، `uuid-ossp`، `pgcrypto`.

## Alternatives Considered

### SQL Server
- **نقطه قوت:** ادغام با اکوسیستم Microsoft.
- **نقطه ضعف:** هزینه license، عدم پشتیبانی از JSONB (فقط JSON بدون index).
- **رد شد چون:** هزینه برای مشتری ایرانی قابل توجیه نیست.

### MySQL
- **نقطه قوت:** سادگی.
- **نقطه ضعف:** RLS وجود ندارد، JSONB به‌اندازه PostgreSQL قوی نیست.
- **رد شد چون:** RLS برای per-user policies ضروری است.

### Oracle
- **رد شد چون:** هزینه بسیار بالا، overkill برای CMMS.

## Consequences

### مثبت:
- بدون هزینه license.
- JSONB برای فرم‌های پویا عالی.
- RLS امنیت real را فراهم می‌کند.
- مهاجرت از Supabase بدون درد.

### منفی:
- نیاز به تخصص PostgreSQL در تیم.
- ابزار GUI ضعیف‌تر از SQL Server Management Studio (اما pgAdmin و DBeaver کافی هستند).
