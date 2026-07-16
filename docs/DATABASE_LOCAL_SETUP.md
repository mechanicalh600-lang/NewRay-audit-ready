# راهنمای دیتابیس PostgreSQL محلی — NewRay

> ⚠️ **توجه مهم**: این راهنما برای رفع یک سوءتفاهم رایج درباره معماری پروژه نوشته شده.

---

## 🚨 سوءتفاهم دیپ‌سیک (و دیگر ابزارهای AI)

دیپ‌سیک پیشنهاد داده:
> "ایجاد کلاینت جدید PostgreSQL: `lib/postgresClient.ts` با `import { Pool } from 'pg'`"
> "سرویس‌ها باید به‌جای فراخوانی‌های Supabase، از کوئری‌های مستقیم SQL استفاده کنند."

**این پیشنهاد اشتباه است و نباید اعمال شود.** بیایedes ببینیم چرا.

---

## ✅ معماری واقعی پروژه NewRay

پروژه **از قبل** به PostgreSQL محلی متصل است. نیازی به تغییر کلاینت نیست.

### چرا دیپ‌سیک اشتباه می‌کند؟

دیپ‌سیک نام‌های متغیرها را می‌بیند (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) و فکر می‌کند پروژه از Supabase Cloud استفاده می‌کند. اما این فقط **نام‌های legacy** هستند که برای سازگاری با کد قدیمی نگه داشته شده‌اند.

### ساختار واقعی اتصال

```
┌─────────────────────────────────────────────────────────────────┐
│ فرانت‌اند (مرورگر)                                                │
│                                                                  │
│  apiClient.ts → RayApiClient (lib/rayApi/client.ts)             │
│      ↓                                                           │
│  HTTP REST (fetch) — PostgREST-like syntax                      │
│      ↓                                                           │
│  VITE_API_URL = http://127.0.0.1:5173 (Vite proxy → :3000)     │
└─────────────────────────────────────────────────────────────────┘
                              ↓ HTTP
┌─────────────────────────────────────────────────────────────────┐
│ بک‌اند (Node.js) — scripts/local-api-server.mjs                 │
│                                                                  │
│  import pg from 'pg';  ← ✅ از قبل از pg استفاده می‌کند!        │
│  const pool = new pg.Pool({...});                               │
│      ↓                                                           │
│  queryWithSession(pool, session, sql, params)                   │
│      ↓                                                           │
│  PostgreSQL محلی (127.0.0.1:5432/newray)                       │
└─────────────────────────────────────────────────────────────────┘
```

### شواهد

۱. **بک‌اند از `pg` استفاده می‌کند** (نه Supabase):
```javascript
// scripts/local-api-server.mjs (خط ۹)
import pg from 'pg';
// خط ۷۸
const pool = new pg.Pool({
  host: process.env.POSTGRES_HOST || '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT || 5432),
  database: process.env.POSTGRES_DB || 'newray',
  user: process.env.API_POSTGRES_USER || process.env.POSTGRES_USER || 'postgres',
  password: process.env.API_POSTGRES_PASSWORD || ...,
});
```

۲. **فرانت‌اند از `RayApiClient` استفاده می‌کند** (نه supabase-js):
```typescript
// apiClient.ts
import { RayApiClient } from './lib/rayApi';
export const api = new RayApiClient(apiUrl, apiKey, httpFetch, getSessionToken);
```

۳. **هیچ `@supabase/supabase-js` در package.json نیست**:
```json
"dependencies": {
  "@google/genai": "*",
  "bcryptjs": "^3.0.3",
  "exceljs": "^4.4.0",
  "html2pdf.js": "^0.10.1",
  "jsqr": "^1.4.0",
  "lucide-react": "^0.344.0",
  "react": "^18.2.0",
  "react-date-object": "^2.1.9",
  "react-dom": "^18.2.0",
  "react-router-dom": "^6.22.3",
  "recharts": "^2.12.3",
  "xlsx": "^0.18.5",
  "xlsx-js-style": "^1.2.0"
}
// ❌ هیچ @supabase/supabase-js وجود ندارد!
```

۴. **`supabaseClient.ts` فقط یک alias deprecated است**:
```typescript
// supabaseClient.ts
/** @deprecated — از apiClient استفاده کنید */
export { api, ... } from './apiClient';
export { default } from './apiClient';
```

۵. **سینتکس `.from().select()` شبیه Supabase است اما HTTP REST است**:
`RayApiClient` (در `lib/rayApi/client.ts`) یک پیاده‌سازی سفارشی از سینتکس PostgREST است که با `local-api-server.mjs` صحبت می‌کند. این فقط یک API interface هست که شبیه Supabase طراحی شده تا مهاجرت آسان باشد.

---

## ✅ آنچه واقعاً باید انجام دهید

### ۱) دیتابیس محلی را راه‌اندازی کنید

```sql
-- در psql (به‌عنوان postgres superuser)
CREATE DATABASE newray;
```

### ۲) متغیرهای محیطی `.env.local` را تنظیم کنید

```env
# اتصال به PostgreSQL محلی
POSTGRES_PASSWORD=<پسورد postgres شما>
POSTGRES_DB=newray
POSTGRES_HOST=127.0.0.1
POSTGRES_PORT=5432

# کاربر API (least-privilege) — اختیاری، می‌توانید از postgres استفاده کنید
API_POSTGRES_USER=postgres
API_POSTGRES_PASSWORD=<پسورد postgres شما>

# کلید API (فرانت‌اند این را به بک‌اند می‌فرستد)
LOCAL_API_KEY=local-dev-anon-key-000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
VITE_API_KEY=local-dev-anon-key-000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000

# JWT secret برای نشست (حداقل ۱۶ کاراکتر، ترجیحاً ۳۲+)
LOCAL_API_JWT_SECRET=<یک رشته تصادفی حداقل ۱۶ کاراکتری>
LOCAL_API_REQUIRE_SESSION=true

# URL فرانت‌اند (Vite proxy می‌زند به بک‌اند)
VITE_API_URL=http://127.0.0.1:5173
VITE_SUPABASE_URL=http://127.0.0.1:5173
VITE_SUPABASE_ANON_KEY=local-dev-anon-key-000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000

# تنظیمات رمز عبور
MIN_PASSWORD_LENGTH=8
```

> **نکته**: `VITE_SUPABASE_URL` و `VITE_SUPABASE_ANON_KEY` فقط نام‌های legacy هستند. مقادیر آنها به PostgreSQL محلی اشاره می‌کند (از طریق Vite proxy). **این‌ها را حذف نکنید** چون کد قدیمی ممکن است به آنها ارجاع دهد.

### ۳) اسکیمای دیتابیس را اعمال کنید

```bash
# اسکیمای کامل
npm run db:setup

# یا migrations (شامل اصلاحات امنیتی)
npm run db:migrate

# ساخت نقش least-privilege (اختیاری)
npm run db:setup-app-role

# ساخت admin پیش‌فرض
npm run db:seed-admin
```

### ۴) سرور را اجرا کنید

```bash
npm run dev:stack
```

این دستور همزمان اجرا می‌کند:
- **API محلی** روی پورت ۳۰۰۰ (با `pg` به PostgreSQL وصل می‌شود)
- **Vite** روی پورت ۵۱۷۳ (فرانت‌اند، با proxy به API)

### ۵) وارد شوید
- نام کاربری: `admin`
- رمز عبور: `admin`
- بلافاصله رمز را تغییر دهید (الزام سیستم)

---

## ❌ کارهایی که نباید انجام دهید

### ۱) `lib/postgresClient.ts` نسازید
دیپ‌سیک پیشنهاد داده این فایل را بسازید. **این اشتباه است** چون:
- فرانت‌اند (مرورگر) نمی‌تواند مستقیم به PostgreSQL وصل شود (امنیت).
- فرانت‌اند از طریق HTTP با بک‌اند صحبت می‌کند.
- بک‌اند از قبل `pg` دارد در `scripts/local-api-server.mjs`.

### ۲) سرویس‌ها را بازنویسی نکنید
دیپ‌سیک گفته: "توابع `from()`, `select()`, `insert()` باید با کوئری‌های SQL نوشته شوند."

**این اشتباه است** چون:
- `api.from(table).select()` از طریق HTTP به بک‌اند می‌رود.
- بک‌اند آن را به SQL parameterized تبدیل می‌کند و به PostgreSQL می‌زند.
- این لایه‌بندی برای امنیت و نگهداری ضروری است.
- بازنویسی مستقیم SQL در فرانت‌اند = فاجعه امنیتی.

### ۳) `DATABASE_URL` اضافه نکنید
پروژه از متغیرهای جداگانه `POSTGRES_HOST`, `POSTGRES_PORT`, ... استفاده می‌کند. `DATABASE_URL` پشتیبانی نمی‌شود.

### ۴) `PGHOST`, `PGUSER`, `PGPASSWORD` اضافه نکنید
پروژه از `POSTGRES_HOST`, `POSTGRES_USER`, `POSTGRES_PASSWORD` استفاده می‌کند (نه `PG*`).

---

## 🔍 ریشه‌یابی خطای UUID "Super Admin"

دیپ‌سیک درست تشخیص داد که خطای `invalid input syntax for type uuid: "Super Admin"` وجود دارد، اما راهکار آن ناقص بود.

### ریشه واقعی (در فاز ۳ رفع شد)

migration `db_integrity_comprehensive.sql` ستون‌های `messages.sender_id` و `messages.receiver_id` را از `text` به `uuid` تغییر داده بود. اما کد فرانت برای پیام‌های GROUP، `receiver_id = role` (مثل "Super Admin") را set می‌کند که uuid نیست.

### اصلاح اعمال‌شده (در فاز ۳ + ۴)

۱. **migration `zz_fix_schema_incompatibilities.sql`**: این ستون‌ها را به `text` برگرداند.

۲. **اعتبارسنجی UUID در API** (فاز ۴): تابع `validateFilterValues` در `local-api-server.mjs`:
   - نوع ستون را از cache می‌خواند.
   - اگر ستون `uuid` است ولی مقدار uuid نیست، فیلتر به‌جای خطا، نتیجه خالی برمی‌گرداند.
   - این یک لایه defense-in-depth است.

### اگر هنوز خطا می‌بینید

۱. مطمئن شوید migration جدید اعمال شده:
```bash
npm run db:migrate
```

۲. نوع ستون را در دیتابیس بررسی کنید:
```sql
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'messages' AND column_name IN ('sender_id', 'receiver_id');
```
اگر `uuid` دیدید، migration اعمال نشده. اگر `text` دیدید، مشکل حل شده.

۳. سرور را restart کنید:
```bash
# Ctrl+C بزنید، سپس
npm run dev:stack
```

---

## 📋 خلاصه

| مورد دیپ‌سیک | وضعیت | توضیح |
|--------------|-------|-------|
| PostgreSQL محلی نصب کنید | ✅ درست | باید نصب کنید |
| دیتابیس newray بسازید | ✅ درست | باید بسازید |
| `.env.local` تنظیم کنید | ✅ درست | اما نه با PG* یا DATABASE_URL |
| `lib/postgresClient.ts` بسازید | ❌ اشتباه | فرانت‌اند مستقیم به DB وصل نمی‌شود |
| سرویس‌ها را با SQL مستقیم بازنویسی کنید | ❌ اشتباه | لایه‌بندی را حفظ کنید |
| `DATABASE_URL` اضافه کنید | ❌ اشتباه | پروژه از متغیرهای جداگانه استفاده می‌کند |
| اعتبارسنجی UUID در handleTableGet | ✅ انجام شد | فاز ۴ — `validateFilterValues` |
| `queryWithSession` را اصلاح کنید | ❌ لازم نیست | از قبل با `pg.Pool` کار می‌کند |

---

## 🎯 نتیجه

پروژه NewRay **از قبل** به PostgreSQL محلی متصل است. فقط کافی است:
1. PostgreSQL را نصب کنید.
2. دیتابیس `newray` بسازید.
3. `.env.local` را با متغیرهای صحیح پر کنید.
4. `npm run db:setup` و `npm run db:migrate` اجرا کنید.
5. `npm run dev:stack` اجرا کنید.

هیچ تغییری در کد فرانت یا کلاینت لازم نیست. اگر خطایی می‌بینید، احتمالاً migration اعمال نشده یا متغیرهای محیطی اشتباه هستند.
