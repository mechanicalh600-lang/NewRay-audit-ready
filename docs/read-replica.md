# Read Replica (اختیاری — مقیاس خواندن)

برای بار بالای گزارش‌گیری یا داشبورد، می‌توانید PostgreSQL replica راه بیندازید.

## معماری پیشنهادی

```
React SPA → nginx → local-api-server (write + transactional read)
                 ↘ reporting-api (read-only, replica) — اختیاری
PostgreSQL primary ← streaming replication ← standby
PgBouncer (transaction pool) → primary
```

## تنظیمات

1. **Primary**: `wal_level = replica`, `max_wal_senders`, `hot_standby = on` روی standby.
2. **API**: در `.env.local` برای replica فقط گزارش‌های سنگین:
   - `POSTGRES_READ_HOST=replica.internal`
   - `POSTGRES_READ_PORT=5432`
3. **local-api-server**: فعلاً یک pool دارد؛ برای replica جدا، endpoint گزارش یا RPC `exec_read_only_query` را فقط روی replica اجرا کنید (ادمین).
4. **Lag**: `pg_stat_replication` را مانیتور کنید؛ MV داشبورد (`mv_dashboard_stats`) روی primary refresh می‌شود (`npm run db:cron:dashboard`).

## نکات

- RLS و `set_config` روی replica همان session context را نیاز دارد — replica فقط برای SELECTهای بدون RLS per-user یا MVهای ازپیش‌محاسبه‌شده مناسب است.
- PgBouncer روی primary برای 500 کاربر همزمان — `docs/pgbouncer.example.ini`.
