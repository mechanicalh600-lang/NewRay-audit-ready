# 🚀 شروع سریع رای‌نو (NewRay)

این فایل را بخوانید تا در کمترین زمان نرم‌افزار را اجرا کنید.

---

## ✅ پیش‌نیازها

1. **Node.js 20 LTS** — [دانلود](https://nodejs.org/)
2. **PostgreSQL 16+** — [دانلود](https://www.postgresql.org/download/)

---

## 📋 مراحل اجرا (۵ دقیقه)

### ۱) نصب وابستگی‌ها

```bash
npm install
```

اگر خطای peer dependency داد:
```bash
npm install --legacy-peer-deps
```

### ۲) پیکربندی متغیرهای محیطی

**روش آسان (پیشنهادی):**

```bash
# Linux/macOS
npm run setup

# Windows (PowerShell) — با پسورد postgres خودتان
node scripts/generate-env.mjs --password=YOUR_POSTGRES_PASSWORD
```

این دستور فایل `.env.local` را به‌صورت خودکار با مقادیر کارآمد می‌سازد. فقط پسورد postgres خود را جایگزین کنید.

**روش دستی:**

فایل `.env.local.example` را به `.env.local` کپی کنید:

**Linux/macOS:**
```bash
cp .env.local.example .env.local
```

**Windows (PowerShell):**
```powershell
Copy-Item .env.local.example .env.local
```

سپس فایل `.env.local` را باز کنید و **فقط** این موارد را تغییر دهید:

```env
# ⚠️ فقط این خط را با پسورد واقعی postgres خودتان تغییر دهید
POSTGRES_PASSWORD=your-real-postgres-password
POSTGRES_APP_PASSWORD=your-real-postgres-password
API_POSTGRES_PASSWORD=your-real-postgres-password
```

**نکته مهم:** بقیه مقادیر در فایل example به‌صورت پیش‌فرض کار می‌کنند. نیازی به تغییر آن‌ها نیست.

### ۲.۵) بررسی پیکربندی

برای اطمینان از اینکه همه چیز درست تنظیم شده:

```bash
npm run setup:check
```

این دستور بررسی می‌کند:
- ✅ فایل `.env.local` وجود دارد
- ✅ اتصال به PostgreSQL موفق است
- ✅ دیتابیس `newray` وجود دارد
- ✅ schema دیتابیس موجود است
- ✅ کاربر admin وجود دارد

### ۳) ساخت دیتابیس

**اگر دیتابیس `newray` را از قبل ندارید:**

```bash
# با کاربر postgres وارد psql شوید
psql -U postgres -c "CREATE DATABASE newray;"
```

سپس اسکیمای کامل + migration‌ها را اعمال کنید:

```bash
npm run db:setup
```

**⚠️ اگر دیتابیس `newray` را از قبل دارید (از نسخه قبلی):**

`npm run db:setup` به‌صورت هوشمند عمل می‌کند:
- اگر جدول‌ها وجود دارند → فقط migration‌ها را اجرا می‌کند (داده‌ها حفظ می‌شوند)
- اگر دیتابیس خالی است → اسکیمای کامل را می‌سازد

پس می‌توانید با اطمینان اجرا کنید:

```bash
npm run db:setup
```

### ۴) ساخت کاربر ادمین پیش‌فرض

```bash
npm run db:seed-admin
```

این دستور کاربر `admin` با رمز `admin` می‌سازد.

**اگر admin از قبل وجود دارد:** `npm run db:reset-admin` را اجرا کنید تا رمز به `admin` برگردد.

**بلافاصله پس از ورود رمز را تغییر دهید.**

### ۵) اجرای نرم‌افزار

```bash
npm run dev:stack
```

این دستور همزمان:
- API محلی را روی پورت **3000** اجرا می‌کند
- Vite dev server را روی پورت **5173** اجرا می‌کند

سپس مرورگر را روی آدرس زیر باز کنید:

```
http://127.0.0.1:5173
```

### ۶) ورود

- **نام کاربری:** `admin`
- **رمز عبور:** `admin`

---

## 🔧 دستورات مفید

| دستور | کاربرد |
|---|---|
| `npm run dev:stack` | اجرای کامل (API + Vite) |
| `npm run dev` | فقط Vite (اگر API جدا اجرا شده) |
| `npm run db:migrate` | اعمال migration‌های جدید |
| `npm run db:seed-admin` | ساخت/ریست کاربر admin |
| `npm run db:quick-fix` | رفع مشکلات شناخته‌شده schema |
| `npm run db:smoke` | تست اتصال و API |
| `npm run lint` | بررسی کیفیت کد |
| `npm run typecheck` | بررسی تایپ‌های TypeScript |
| `npm run test:unit` | اجرای تست‌های واحد |
| `npm run build` | build production |

---

## ❓ خطاهای رایج

### "Cannot find module 'react-router-dom'"
```bash
npm install
```

### "ECONNREFUSED 127.0.0.1:5432"
PostgreSQL در حال اجرا نیست. سرویس آن را start کنید.

### "password authentication failed for user postgres"
پسورد در `.env.local` با پسورد واقعی PostgreSQL مطابقت ندارد.

### پورت 3000 یا 5173 اشغال است
```bash
# Linux/macOS
lsof -ti tcp:3000 | xargs kill -9
lsof -ti tcp:5173 | xargs kill -9

# Windows
netstat -ano | findstr :3000
# سپس taskkill /PID <pid> /F
```

### صفحه سفید بعد از ورود
- کنسول مرورگر را باز کنید (F12)
- مطمئن شوید API روی پورت 3000 در حال اجراست
- فایل `.env.local` را بررسی کنید

---

## 📚 مستندات بیشتر

- `README.md` — معرفی کلی
- `docs/QUICKSTART.md` — راه‌اندازی سریع (مفصل‌تر)
- `docs/DATABASE_LOCAL_SETUP.md` — تنظیمات دیتابیس
- `docs/USER_GUIDE.md` — راهنمای کاربری
- `docs/RC4_ARCHITECTURE.md` — معماری RC4
- `docs/RC4_FINAL_REPORT.md` — گزارش نهایی RC4

---

## 🎯 نکات مهم

1. **رمز پیش‌فرض admin/admin را حتماً تغییر دهید** پس از اولین ورود.
2. **فایل `.env.local` را هرگز commit نکنید** — فقط روی سیستم خودتان باشد.
3. **پیش از هر اجرا**، مطمئن شوید PostgreSQL در حال اجراست.
4. اگر دیتابیس خراب شد، می‌توانید با `npm run db:setup` دوباره بسازید (داده‌ها حذف می‌شوند).

موفق باشید! 🎉
