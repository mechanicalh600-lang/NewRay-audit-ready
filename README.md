# NewRay-GLM_5.2 (رای‌نو)

سیستم یکپارچه CMMS/EAM — نگهداری و تعمیرات، گزارش‌های پویا، HSE و ماژول‌های اداری. رابط فارسی RTL.

![Version](https://img.shields.io/badge/version-3.0.0-800020)
![Stack](https://img.shields.io/badge/stack-React%2018%20%2B%20Vite%205%20%2B%20TypeScript-blue)
![Database](https://img.shields.io/badge/database-PostgreSQL%2016%2B-336791)

---

## پیش‌نیازها

- **Node.js 20 LTS**
- **PostgreSQL 16+** (محلی)

---

## راه‌اندازی سریع

```bash
# ۱) نصب وابستگی‌ها
npm install

# ۲) پیکربندی محیط
cp .env.local.example .env.local
# سپس .env.local را با مقادیر سیستم خود ویرایش کنید

# ۳) راه‌اندازی دیتابیس (اگر دیتابیس خالی است)
npm run db:setup         # اسکیمای کامل
npm run db:seed-admin    # ساخت admin/admin

# ۴) رفع مشکلات شناخته‌شده (مهم)
npm run db:quick-fix     # تبدیل messages به text + entity_id + tracking_code_safe

# ۵) اجرا
npm run dev:stack        # API :3000 + Vite :5173
```

سپس مرورگر را روی `http://127.0.0.1:5173` باز کنید.

**ورود پیش‌فرض:** `admin` / `admin` (بلافاصله رمز را تغییر دهید)

---

## ساختار پروژه

```
NewRay-GLM_5.2/
├── .cursor/rules/          # قوانین Cursor (۱۳ rule)
├── .github/                # CI/CD workflows
├── apiClient.ts            # کلاینت API (RayApiClient)
├── App.tsx                 # مسیریابی اصلی (HashRouter)
├── index.html              # HTML اصلی
├── index.tsx               # نقطه ورود React + ErrorBoundary
├── components/             # کامپوننت‌های مشترک
│   ├── formDesign/         # طراحی فرم پویا
│   ├── reportTemplate/     # قالب گزارش
│   └── workflow/           # گردش کار
├── config/                 # ثابت‌ها و تنظیمات
├── contexts/               # React Context (AppContext, UserContext)
├── docs/                   # مستندات (راهنما، استقرار، معماری)
├── features/               # ماژول‌های مستقل
│   ├── inspection/         # ماژول بازرسی
│   └── reports/            # موتور گزارش پویا
├── hooks/                  # React hooks
├── lib/rayApi/             # پیاده‌سازی کلاینت API
├── pages/                  # صفحات اپ
│   ├── admin/              # پنل ادمین
│   ├── auth/               # احراز هویت
│   ├── core/               # داشبورد، تنظیمات
│   ├── engineering/        # مهندسی
│   ├── hr/                 # منابع انسانی
│   ├── hse/                # HSE
│   ├── maintenance/        # نگهداری و تعمیر
│   ├── reports/            # گزارش‌ها
│   ├── supply/             # تأمین
│   ├── system/             # سیستم
│   └── workflow/           # گردش کار
├── public/                 # استاتیک (فونت Vazirmatn، آیکن‌ها)
├── routes/                 # guards احراز هویت
├── scripts/                # Node.js (API server، migrations، utils)
│   ├── lib/                # کتابخانه‌های بک‌اند
│   ├── local-api-server.mjs  # سرور API محلی
│   └── quick-fix-schema.mjs  # رفع فوری مشکلات schema
├── services/               # لایه سرویس (logic داده)
├── supabase/               # schema + migrations
│   ├── migrations/         # migration‌های SQL
│   ├── schema_full.sql     # اسکیمای مرجع
│   └── QUICK_FIX.sql       # رفع فوری
├── types.ts                # تایپ‌های مشترک
├── utils/                  # توابع کمکی
├── utils.ts                # re-export از utils/ (deprecated)
├── workflowStore.ts        # state کارتابل و پیام
└── ...config files
```

---

## دستورات پرکاربرد

| دستور | کاربرد |
|-------|--------|
| `npm run dev:stack` | اجرای API + Vite |
| `npm run dev` | فقط Vite (بدون API) |
| `npm run lint` | بررسی کد |
| `npm run typecheck` | TypeScript check |
| `npm run build` | بیلد production |
| `npm run db:setup` | اسکیمای کامل |
| `npm run db:migrate` | اعمال migration‌ها |
| `npm run db:quick-fix` | رفع فوری مشکلات schema |
| `npm run db:seed-admin` | ساخت admin/admin |
| `npm run db:reset-admin` | بازنشانی admin به admin/admin |
| `npm run db:audit` | بررسی اسکیما |
| `npm run preflight` | آمادگی deploy (typecheck + test + build) |

---

## مستندات

- **[QUICKSTART.md](docs/QUICKSTART.md)** — راه‌اندازی سریع
- **[DEVELOPMENT_HISTORY.md](docs/DEVELOPMENT_HISTORY.md)** — تاریخچه توسعه و اصلاحات
- **[DEPLOY_FIXES.md](docs/DEPLOY_FIXES.md)** — اصلاحات امنیتی اعمال‌شده
- **[USER_GUIDE.md](docs/USER_GUIDE.md)** — راهنمای کاربر نهایی
- **[DATABASE_LOCAL_SETUP.md](docs/DATABASE_LOCAL_SETUP.md)** — راهنمای PostgreSQL محلی
- **[CHALLENGES_AND_KNOWN_ISSUES.md](docs/CHALLENGES_AND_KNOWN_ISSUES.md)** — چالش‌ها و known-issues
- **[CURSOR_TOKEN_OPTIMIZATION.md](docs/CURSOR_TOKEN_OPTIMIZATION.md)** — بهینه‌سازی مصرف توکن Cursor
- **[architecture_overview.md](docs/architecture_overview.md)** — معماری پروژه
- **[deploy-checklist.md](docs/deploy-checklist.md)** — چک‌لیست استقرار
- **[archive/worklog-full.md](docs/archive/worklog-full.md)** — لاگ کامل توسعه (۴۰۸KB)

---

## استک فنی

- **فرانت‌ورک:** React 18 + Vite 5
- **زبان:** TypeScript 5
- **مسیریابی:** react-router-dom v6 (HashRouter)
- **استایل:** Tailwind CSS 3 + CSS variables
- **آیکن‌ها:** lucide-react
- **چارت‌ها:** recharts
- **بک‌اند:** API محلی سفارشی (`scripts/local-api-server.mjs`)
- **دیتابیس:** PostgreSQL 16+ (از طریق `pg`)
- **PWA:** vite-plugin-pwa

---

## توسعه با Cursor

این پروژه شامل ۱۳ rule در `.cursor/rules/` است که به‌طور خودکار بر اساس نوع فایل فعال می‌شوند. برای راهنمای بهینه‌سازی مصرف توکن، `docs/CURSOR_TOKEN_OPTIMIZATION.md` را بخوانید.

---

## نسخه

`3.0.0` — تعریف‌شده در `package.json`

---

## لایسنس

Private — پروژه داخلی
