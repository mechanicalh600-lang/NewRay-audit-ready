# برنامه تست NewRay — Test Plan

> **نسخه**: 1.0.0
> **تاریخ تدوین**: هم‌زمان با Phase 8 — RC1-D
> **مرجع معماری**: `docs/ARCHITECTURE_MANIFESTO_V2.md` (۱۰ موتور)
> **دامنه**: ۱۵ ماژول اصلی پلتفرم NewRay
> **مخاطب**: تیم QA، توسعه‌دهندگان، Product Owner

---

## ۰. اصول کلی Test Plan

### ۰.۱. سطوح تست
1. **Unit Test** — هر تابع/هوک خالص به‌صورت مجزا (Vitest).
2. **Integration Test** — تعامل یک ماژول با دیتابیس/سرویس‌های دیگر.
3. **End-to-End (E2E) Test** — فلش کامل کاربری از login تا خروجی نهایی (Playwright پیشنهادی).
4. **Security Test** — نفوذ، privilege escalation، data leakage.
5. **Performance Test** — latency، throughput، resource usage.
6. **Regression Test** — عدم شکست الگوهای موجود پس از تغییر.
7. **User Acceptance Test (UAT)** — تأیید Product Owner از رفتار واقعی.

### ۰.۲. محیط‌های تست
- **dev** — روی ماشین توسعه‌دهنده، دیتابیس محلی seed شده.
- **staging** — روی سرور داخلی، دیتابیس کپی از production (با data masking).
- **production** — فقط smoke test و monitoring.

### ۰.۳. داده‌های تست
- Seed data ثابت برای smoke و unit.
- Random data با faker برای load test.
- Edge cases مکتوب در `tests/fixtures/edge_cases.json` (پیشنهادی).

### ۰.۴. اولویت‌بندی
- **P0 (Blocker)** — عملکرد اصلی بدون آن غیر ممکن است (login، submit فرم، logout).
- **P1 (Critical)** — عملکرد اصلی با workaround ممکن است (notification دیر برسد).
- **P2 (Major)** — عملکرد ثانویه (export PDF).
- **P3 (Minor)** — UX polish (dark mode toggle animation).

### ۰.۵. تعریف «Pass»
یک تست **Pass** است وقتی:
1. رفتار با spec مطابقت دارد.
2. در محدوده SLA (در بخش Performance هر ماژول) اجرا می‌شود.
3. هیچ side-effect ناخواسته‌ای روی سایر ماژول‌ها ندارد.
4. audit log به‌درستی ثبت شده.

### ۰.۶. tools پیشنهادی
- **Unit**: Vitest (پروژه قبلاً `vitest.config.ts` دارد).
- **E2E**: Playwright.
- **API**: `scripts/smoke-test-api.mjs` (موجود) + `newman` برای Postman.
- **Load**: `k6` یا `autocannon`.
- **Security**: `OWASP ZAP`، `sqlmap` (manual)، `nuclei`.

---

## ۱. Authentication

**فایل‌ها**: `pages/auth/Login.tsx`, `services/auth.ts`, `scripts/server/handlers/auth.mjs`, `scripts/lib/password-auth.mjs`, `scripts/lib/session-token.mjs`, `scripts/server/middleware/auth.mjs`

### 1.1. Functional Test (P0)
| # | سناریو | ورودی | خروجی مورد انتظار |
|---|---|---|---|
| F1.1 | login با اعتبار معتبر | username/password صحیح | 200 + `access_token` + `expires_at` + redirect به Dashboard |
| F1.2 | login با رمز اشتباه | `admin/wrongpass` | 401 + پیام فارسی «نام کاربری یا رمز عبور اشتباه است» |
| F1.3 | login با کاربر غیرفعال | `disabled_user/pass` | 403 + پیام «کاربر غیرفعال است» |
| F1.4 | logout | session معتبر | `revoked_tokens` insert + کلاینت `localStorage.clear()` + redirect `/login` |
| F1.5 | logout با token باطل | expired token | 401 (نه 500) |
| F1.6 | change-password | session + old + new (valid) | 200 + `is_default_password=false` + نشست بعدی mustChangePassword=false |
| F1.7 | change-password با old اشتباه | wrong old | 400 + پیام فارسی |
| F1.8 | change-password با new ضعیف | `123` | 400 + پیام policy |
| F1.9 | mustChangePassword flow | user با `is_default_password=true` | redirect به `/change-password`، نشست محدود (فقط change-password/me/logout) |
| F1.10 | mustChangePassword bypass | user با mustChangePassword، request به `/rest/v1/work_orders` | 403 + پیام «ابتدا رمز را تغییر دهید» |
| F1.11 | lockout بعد ۵ تلاش ناموفق | ۵ بار password اشتباه | `account_locked_until` set + 423 + پیام lockout |
| F1.12 | lockout expiry | پس از ۱۵ دقیقه | login با رمز صحیح موفق |
| F1.13 | password history | new == یکی از ۵ مورد اخیر | 400 + پیام «رمز قبلاً استفاده شده» |
| F1.14 | session expiry | session با exp گذشته | 401 در request بعدی |
| F1.15 | GET `/auth/v1/me` | token معتبر | user object بدون `password_hash` |

### 1.2. Integration Test (P1)
- با **Security Engine**: تغییر نقش کاربر باید در session بعدی اعمال شود (نه همین session).
- با **Notification Engine**: lockout باید `auth.lockout.v1` emit کند و Notification Engine به admin پیام بدهد.
- با **Admin Panel**: غیرفعال‌کردن کاربر توسط admin باید session فعلی او را revoke کند (به‌محض request بعدی، 401).
- با **Audit Log**: هر login/logout/change-password در `data_change_audit` با `actor`, `ip`, `user_agent` ثبت شود.
- با **Rule Engine**: ۳ login ناموفق پیاپی از یک IP → rule `auth.brute_force.v1` → alert به admin.

### 1.3. Security Test (P0)
| # | سناریو | روش | مورد انتظار |
|---|---|---|---|
| S1.1 | JWT forgery | craft JWT با secret حدسی `newray-dev-jwt-secret-min16chars` | اگر secret ضعیف است، باید reject شود (تست: rotation انجام شده، باید fail) |
| S1.2 | JWT alg=none | ارسال `{alg:'none'}` | reject + log |
| S1.3 | JWT replay پس از logout | token یکبار استفاده، logout، استفاده مجدد | 401 (چون revoked_tokens) |
| S1.4 | SQL injection در login | `' OR '1'='1` در username | 401 (parameterized) |
| S1.5 | Timing attack | ۱۰۰۰ بار login رمز صحیح + ۱۰۰۰ بار رمز اشتباه، زمان‌سنجی | تفاوت < ۵۰ms (bcrypt constant-ish) |
| S1.6 | Brute force از چند IP | ۱۰۰ IP × ۵ تلاش با همان username | lockout روی username فعال (نه فقط IP) |
| S1.7 | Account enumeration | پیام «user not found» vs «wrong password» | پیام یکسان (نه leakage) |
| S1.8 | Session fixation | set `localStorage.session_token` قبل login | پس از login، token جدید (نه همان) |
| S1.9 | Default password bypass API | `POST /auth/v1/login` با `admin/admin` بدون رفتن به فرانت | 403 (نه 200) یا 200 با scope محدود |
| S1.10 | Password in URL | GET با `?password=...` | reject + log + audit |
| S1.11 | Weak password policy | `password` (کوتاه)، `12345678` (بدون complexity)، `aaaaaaaaaa` (بدون variety) | همگی reject |
| S1.12 | Rate limit auth | ۱۰۰ login در ۱ دقیقه از یک IP | بعد از ۱۰ام، 429 |
| S1.13 | CORS attack | cross-origin POST از `evil.com` | reject (CORS whitelist) |
| S1.14 | Cookie theft (اگر cookie استفاده می‌شود) | XSS | httpOnly + SameSite=Strict |
| S1.15 | Password hash leakage | GET `/app_users` | `password_hash` در response نباشد (RLS + column allowlist) |

### 1.4. Performance Test (P1)
| Metric | SLA | ابزار |
|---|---|---|
| login latency (p95) | < 500ms | `autocannon` |
| login throughput | ۲۰ login/sec sustainable | `k6` |
| `/me` latency | < 50ms | `autocannon` |
| bcrypt verify | < 250ms (cost=12) | bench |
| Session verify per request | < 5ms | middleware bench |

### 1.5. Regression Test (P0)
- پس از تغییر bcrypt cost، همه پسوردها هنوز verify می‌شوند (مهاجرت).
- پس از تغییر JWT secret، همه نشست‌ها invalidate می‌شوند (انتظار).
- پس از اضافه‌کردن RLS per-user، login هنوز کار می‌کند.
- پس از refactor auth.ts، Login.tsx بدون تغییر کار می‌کند.
- `scripts/smoke-test-api.mjs` هنوز pass می‌شود.

### 1.6. User Acceptance Test (P0)
- کاربر می‌تواند با کد پرسنلی یا username وارد شود.
- پیام خطا فارسی و قابل فهم است.
- بعد از ۵ تلاش ناموفق، کاربر می‌داند که قفل شده و تا چه ساعت.
- بعد از تغییر رمز، کاربر به‌صورت خودکار به داشبورد منتقل می‌شود.
- ادمین می‌تواند از پنل، رمز کاربر را reset کند (با یکبار مصرف).
- کاربر در تب دوم می‌تواند login کند و نشست‌ها مستقل باشند.

---

## ۲. Work Orders

**فایل‌ها**: `pages/maintenance/WorkOrders.tsx`, `pages/maintenance/WorkOrderList.tsx`, `pages/maintenance/ServiceRepair.tsx`

### 2.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F2.1 | ثبت دستور کار جدید با تمام فیلدها | رکورد ایجاد + tracking code + در لیست ظاهر |
| F2.2 | ثبت با فیلدهای اجباری خالی | validation error فارسی |
| F2.3 | ویرایش دستور کار در حالت Draft | ذخیره موفق |
| F2.4 | ویرایش دستور کار Completed | 403 (نه editable) |
| F2.5 | حذف دستور کار (soft delete) | `deleted_at` set + از لیست حذف + در admin قابل بازیابی |
| F2.6 | Status change: Draft → Assigned | status تغییر + audit |
| F2.7 | Status change: Assigned → In Progress | نیازمند assignee = actor یا admin |
| F2.8 | Status change: In Progress → Completed | نیازمند فیلد `actual_hours` + `resolution` |
| F2.9 | Status change backward (Completed → In Progress) | فقط admin + reason الزامی |
| F2.10 | Assign به کاربر | assignee_id set + notification به وی |
| F2.11 | Reassign | notification به assignee قبلی و جدید |
| F2.12 | Attach part | inventory کاهش + cost recalculation |
| F2.13 | Attach labor hours | cost recalculation |
| F2.14 | Print work order | PDF با template مشخص |
| F2.15 | Filter بر اساس equipment | فقط WOهای آن equipment |

### 2.2. Integration Test (P1)
- با **Inventory**: attach part باید موجودی را کم کند (transaction).
- با **Cost Tracking**: هر تغییر در parts/labor باید `total_cost` recalc شود.
- با **Workflow Engine**: ثبت WO ممکن است workflow شروع کند (با config).
- با **Notifications**: assign/reassign/status_change → notification.
- با **KPIs**: WO Completed باید در MTTR/MTBF محاسبه شود.
- با **Audit Log**: هر تغییر در `data_change_audit`.
- با **Cartable**: WO در کارتابل assignee ظاهر شود.

### 2.3. Security Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| S2.1 | IDOR | کاربر A دسترسی به WO کاربر B با URL | 403 (RLS) |
| S2.2 | Mass assignment | PATCH با `{role:'admin'}` در body | فیلد ناشناخته ignore یا 400 |
| S2.3 | XSS در `description` | `<script>` | sanitize در render |
| S2.4 | SQL injection در filter | `?equipment_id=1; DROP TABLE` | parameterized → reject |
| S2.5 | Unauthorized status change | کاربر عادی WO دیگر را close کند | 403 |
| S2.6 | Soft-delete bypass | DELETE مستقیم از API | 403 (admin only) |
| S2.7 | Cost tampering | کاربر `total_cost` را در body set کند | server ignores (computed server-side) |
| S2.8 | Audit log tampering | PATCH `/data_change_audit` | 403 (read-only table) |

### 2.4. Performance Test (P1)
| Metric | SLA |
|---|---|
| List ۱۰۰ WO (paged) | < 500ms |
| Filter + sort ۱۰K WO | < 800ms |
| Create WO | < 400ms |
| Status change + notification | < 600ms (async) |
| Dashboard tile count WO | < 200ms (MV or cache) |

### 2.5. Regression Test (P0)
- تغییر در `work_order_status` migration نباید رکوردهای قبلی را بشکند.
- اضافه‌کردن field جدید در form نباید رکوردهای قدیمی را خراب کند.
- تغییر tracking code format نباید روی رکوردهای قدیمی اثر بگذارد.
- Pagination همچنان درست کار می‌کند.
- Export Excel با ۱۰K رکورد هنوز تولید می‌شود.

### 2.6. UAT (P0)
- تکنسین می‌تواند WO را در تبلت باز کند، وضعیت را عوض کند.
- مدیر می‌تواند همه WOهای امروز را در یک نگاه ببیند.
- کاربر می‌تواند WO را چاپ کند (PDF تمیز، RTL).
- بعد از Close، کاربر نمی‌تواند ویرایش کند (مگر admin).

---

## ۳. PM Scheduler

**فایل‌ها**: `pages/maintenance/PMScheduler.tsx`, `scripts/cron-generate-pm-work-orders.mjs`

### 3.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F3.1 | ایجاد برنامه PM با frequency روزانه | رکورد در `pm_schedules` + next_run_date محاسبه |
| F3.2 | ایجاد برنامه هفتگی | next_run_date = ۷ روز بعد |
| F3.3 | ایجاد برنامه ماهانه | next_run_date = ۳۰ روز بعد (یا شمسی) |
| F3.4 | برنامه با equipment الزامی | validation در صورت خالی بودن |
| F3.5 | برنامه با task list | tasks در template ذخیره |
| F3.6 | Disable برنامه | `is_active=false` + cron آن را skip می‌کند |
| F3.7 | ویرایش برنامه | next_run_date recalc |
| F3.8 | حذف برنامه | soft delete + WOهای تولید شده دست‌نخورده |
| F3.9 | اجرای cron با برنامه‌های سررسید | WO برای هر schedule تولید + next_run_date++ |
| F3.10 | اجرای cron با برنامه‌های غیرفعال | هیچ WO تولید نشود |
| F3.11 | اجرای cron با schedule سررسید شده دو روز پیش | یک WO (نه دو) + next_run_date = امروز + frequency |
| F3.12 | تخصیص assignee خودکار | WO جدید با assignee از schedule |
| F3.13 | Tracking code خودکار | فرمت `PM-YYYYMM-NNNN` |

### 3.2. Integration Test (P1)
- با **Work Orders**: cron باید WO با status=Auto-Generated ایجاد کند.
- با **Notifications**: WO جدید → notification به assignee.
- با **Equipment**: حذف equipment باید scheduleهای آن را disable یا warning دهد.
- با **Workflow**: WO ممکن است workflow اختصاصی PM داشته باشد.
- با **Cost Tracking**: WO تولید شده در هزینه‌های PM لحاظ شود.
- با **KPIs**: درصد اجرای PM به‌موقع محاسبه شود.

### 3.3. Security Test (P1)
| # | سناریو | مورد انتظار |
|---|---|---|
| S3.1 | ایجاد schedule توسط غیر-admin | 403 |
| S3.2 | اجرای cron با credential‌های ضعیف | reject + log |
| S3.3 | SQL injection در frequency | parameterized |
| S3.4 | دسترسی به schedule کارخانه دیگر | 403 (RLS per-factory در آینده) |
| S3.5 | Cron token leakage | فایل log نباید password داشته باشد |

### 3.4. Performance Test (P1)
| Metric | SLA |
|---|---|
| اجرای cron با ۱۰۰ schedule | < ۳۰s |
| اجرای cron با ۱۰K schedule | < ۵min (batch) |
| Query scheduleهای سررسید | < ۲۰۰ms (index روی next_run_date) |
| ایجاد WO در cron | < ۱۰۰ms per WO (bulk insert) |

### 3.5. Regression Test (P0)
- تغییر فرمت تاریخ شمسی نباید next_run_date را خراب کند.
- اضافه‌کردن فیلد جدید به schedule نباید cron را بشکند.
- اجرای دو بار cron در یک روز نباید دو WO تولید کند (idempotency).
- پس از migration، schedule‌های قدیمی هنوز فعال‌اند.

### 3.6. UAT (P1)
- مدیر نگهداری می‌تواند یک برنامه PM را برای یک equipment تعریف کند.
- هر روز صبح، WOهای PM به‌صورت خودکار در کارتابل تکنسین ظاهر می‌شود.
- مدیر می‌تواند برنامه‌های سررسید نشده را در یک لیست ببیند.
- اگر equipment خارج از سرویس شد، می‌توان schedule را موقتاً disable کرد.

---

## ۴. KPIs

**فایل‌ها**: `pages/maintenance/KPIs.tsx`, RPCs: `get_maintenance_kpis`, `get_monthly_kpi_trend`, `get_cost_by_equipment`

### 4.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F4.1 | نمایش KPI برای ۳۰ روز اخیر | MTTR, MTBF, availability, total_cost |
| F4.2 | تغییر بازه به ۹۰ روز | recalculation |
| F4.3 | تغییر بازه به ۱۲ ماه | chart ماهانه نمایش |
| F4.4 | فیلتر بر اساس equipment | KPI فقط آن equipment |
| F4.5 | فیلتر بر اساس کارخانه | KPI فقط آن کارخانه |
| F4.6 | چارت cost by equipment | top 10 equipment |
| F4.7 | بدون داده | پیام «داده‌ای موجود نیست» به‌جای NaN |
| F4.8 | داده ناقص (WO بدون start_time) | skip از MTTR + warning |
| F4.9 | Export PDF داشبورد | خروجی تمیز با اعداد فارسی |
| F4.10 | Refresh | داده به‌روز (نه cache) |

### 4.2. Integration Test (P1)
- با **Work Orders**: هر WO Completed باید در KPI لحاظ شود.
- با **Cost Tracking**: `total_cost` از Cost Tracking می‌آید.
- با **Materialized Views**: dashboard_mv باید به‌روز باشد (cron `cron-refresh-dashboard.mjs`).
- با **Reports**: KPI قابل export به report engine.

### 4.3. Security Test (P1)
| # | سناریو | مورد انتظار |
|---|---|---|
| S4.1 | دسترسی کاربر غیرمجاز | 403 (permission `maintenance:kpi:read`) |
| S4.2 | Data leakage از کارخانه دیگر | RLS روی `work_orders` فیلتر می‌کند |
| S4.3 | SQL injection در range | parameterized |
| S4.4 | RPC با پارامتر مخرب | reject |

### 4.4. Performance Test (P0)
| Metric | SLA |
|---|---|
| بارگذاری اولیه داشبورد | < ۲s |
| RPC `get_maintenance_kpis` | < ۸۰۰ms (با MV) |
| RPC `get_monthly_kpi_trend` | < ۵۰۰ms |
| RPC `get_cost_by_equipment` | < ۵۰۰ms |
| روی ۱ میلیون WO | < ۳s (MV حیاتی) |

### 4.5. Regression Test (P1)
- تغییر schema `work_orders` نباید RPC را بشکند.
- اگر MV drop شود، fallback به query مستقیم کار کند.
- اعداد KPI باید با گزارش جزئیات هم‌خوان باشند.

### 4.6. UAT (P1)
- مدیر می‌تواند در یک نگاه وضعیت نگهداری را ببیند.
- چارت‌ها قابل فهم‌اند (نه ناخوانا).
- اعداد به‌صورت فارسی و با comma جدا شده‌اند.
- می‌تواند بازه را به دلخواه تنظیم کند.

---

## ۵. Cost Tracking

**فایل‌ها**: `pages/maintenance/ServiceRepair.tsx`, RPCهای محاسبه هزینه، `work_orders.labor_cost`, `parts_cost`, `total_cost`

### 5.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F5.1 | افزودن part با قیمت | `parts_cost` recalc |
| F5.2 | افزودن چند part | sum درست |
| F5.3 | حذف part | recalc کاهشی |
| F5.4 | ثبت labor hours با نرخ | `labor_cost` recalc |
| F5.5 | ثبت با نرخ specialty (مثلاً сварکار) | نرخ specialty اعمال |
| F5.6 | `total_cost = parts + labor + overhead` | محاسبه خودکار |
| F5.7 | `overhead` بر اساس فرمول | درست |
| F5.8 | Cost در زمان Status=Completed freeze | تغییر بعدی مجاز نیست (مگر admin) |
| F5.9 | Cost با currency | ریال، با comma |
| F5.10 | Cost report per equipment | aggregate درست |
| F5.11 | Cost report per month | aggregate درست |
| F5.12 | Cost با quantity صفر | `parts_cost = 0` (نه NaN) |

### 5.2. Integration Test (P1)
- با **Inventory**: استفاده از part باید price را از `parts.unit_price` بگیرد.
- با **Work Orders**: status change به Completed باید cost را freeze کند.
- با **KPIs**: `total_cost` به KPI می‌رود.
- با **Reports**: گزارش هزینه ماهانه.
- با **Audit**: تغییر در cost باید در audit log با before/after باشد.

### 5.3. Security Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| S5.1 | Tampering `total_cost` | server computed، client value ignore |
| S5.2 | Negative cost | validation reject |
| S5.3 | Cost leakage بین کارخانه | RLS |
| S5.4 | XSS در `cost_note` | sanitize |
| S5.5 | دسترسی به cost بدون مجوز | 403 (`maintenance:cost:read`) |

### 5.4. Performance Test (P1)
| Metric | SLA |
|---|---|
| Recalc cost برای ۱۰۰ parts | < ۲۰۰ms |
| Report cost ماهانه با ۱۰K WO | < ۳s (MV) |
| Aggregation per equipment | < ۱s |

### 5.5. Regression Test (P1)
- تغییر نرخ labor نباید WOهای قدیمی را عوض کند (snapshot نرخ در زمان ثبت).
- تغییر overhead formula نباید رکوردهای Closed را عوض کند.
- اعداد باید با فاکتور انبار هم‌خوان باشند.

### 5.6. UAT (P1)
- مدیر مالی می‌تواند هزینه ماهانه نگهداری را ببیند.
- هزینه‌ها قابل تفکیک به parts/labor/overhead.
- در صورت تغییر نرخ، گذشته ثابت می‌ماند.
- خروجی Excel قابل ارائه به حسابداری.

---

## ۶. Notifications

**فایل‌ها**: `services/notifications.ts`, `hooks/useNotifications.ts`, `hooks/useUnreadPolling.ts`

### 6.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F6.1 | ایجاد notification برای کاربر | رکورد insert + در لیست کاربر ظاهر |
| F6.2 | ایجاد برای role | همه کاربران با آن role دریافت |
| F6.3 | ایجاد برای ALL | همه کاربران دریافت |
| F6.4 | نمایش لیست به ترتیب جدیدترین | order by created_at desc |
| F6.5 | Mark as read (تکی) | `is_read=true`, `read_at` set |
| F6.6 | Mark all as read | bulk update |
| F6.7 | تعداد unread | صحیح |
| F6.8 | Notification با link | link قابل کلیک |
| F6.9 | Notification با metadata | metadata در detail نمایش |
| F6.10 | Auto-expire | بعد از `expires_at`، در لیست نباشد |
| F6.11 | Polling | هر ۳۰s تعداد unread refresh |
| F6.12 | Real-time (اگر WebSocket) | بدون polling، فوری |

### 6.2. Integration Test (P1)
- با **Workflow**: step_changed → notification به assignee جدید.
- با **Rule Engine**: rule action → notification.
- با **Messages**: notification و message دو سیستم مجزا (نه overlap).
- با **Auth**: کاربر فقط notificationهای خودش را می‌بیند (RLS).

### 6.3. Security Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| S6.1 | خواندن notification دیگران | 403 (RLS per-user) |
| S6.2 | Mark as read برای دیگری | 403 |
| S6.3 | Injection در title | sanitize |
| S6.4 | spam با script | rate limit |
| S6.5 | IDOR | `?id=other_user_notif` | 403 |

### 6.4. Performance Test (P1)
| Metric | SLA |
|---|---|
| GET notifications (۵۰) | < ۳۰۰ms |
| GET unread count | < ۱۰۰ms |
| Polling load (۱۰۰ کاربر × هر ۳۰s) | < ۵۰% CPU |
| Insert notification | < ۱۰۰ms |
| Bulk insert (۱۰۰۰) | < ۲s |

### 6.5. Regression Test (P0)
- پس از فعال‌سازی RLS per-user، کاربر فقط notificationهای خودش را می‌بیند (این یک retrofit از V1 C3 است).
- polling نباید بعد از logout ادامه یابد.
- notification نباید duplicate ساخته شود (idempotency_key).

### 6.6. UAT (P1)
- کاربر در نوار بالا تعداد unread را می‌بیند.
- با کلیک روی زنگ، لیست باز می‌شود.
- با کلیک روی یک notification، به صفحه مربوطه می‌رود.
- می‌تواند «همه را خوانده‌شده» بزند.

---

## ۷. Dynamic Forms

**فایل‌ها**: `components/DynamicFormRenderer.tsx`, `utils/validateDynamicForm.ts`, `utils/fieldConditions.ts`, `utils/useComputedFields.ts`, `services/reportDefinitions.ts`, `services/formVersioning.ts`

### 7.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F7.1 | رندر فرم با ۱۰ فیلد | همه فیلدها در UI |
| F7.2 | Validation required | فیلد خالی → خطا |
| F7.3 | Validation min/max | عدد خارج range → خطا |
| F7.4 | Validation regex | pattern mismatch → خطا |
| F7.5 | Computed field | وابسته تغییر → recalc |
| F7.6 | Computed با format | `{{value}}` جایگزین |
| F7.7 | showIf true | فیلد نمایش |
| F7.8 | showIf false | فیلد مخفی + از payload حذف |
| F7.9 | requiredIf | شرط برقرار → required |
| F7.10 | requiredIf false | اختیاری |
| F7.11 | lookup با جستجو | نتایج فیلتر |
| F7.12 | multi_select | چند مقدار ذخیره |
| F7.13 | matrix | جدول row×col |
| F7.14 | time_pair | شروع/پایان + duration |
| F7.15 | repeatable_list | افزودن/حذف آیتم |
| F7.16 | repeatable_section | زیرفرم تکرارشونده |
| F7.17 | attendance | گرید حضور |
| F7.18 | file upload | فایل ذخیره + preview |
| F7.19 | save draft | بدون validation |
| F7.20 | submit | validation + persist + snapshot |
| F7.21 | edit با snapshot قدیمی | فرم قدیمی نمایش، نه جدید |
| F7.22 | preview نسخه draft | بدون affect published |

### 7.2. Integration Test (P1)
- با **Metadata Registry**: نسخه published خوانده شود.
- با **Workflow Engine**: submit → workflow start.
- با **Security Engine**: field-level permission.
- با **Report Engine**: payload قابل query.
- با **Template Engine**: label/help با template.

### 7.3. Security Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| S7.1 | XSS در label | sanitize |
| S7.2 | SQL در lookup filter | parameterized |
| S7.3 | Lookup روی جدول غیرمجاز | allowlist |
| S7.4 | File upload با extension مخرب | reject (mime + ext check) |
| S7.5 | File size > limit | reject |
| S7.6 | Mass assignment | فیلدهای خارج schema ignore |
| S7.7 | Computed expression injection | sandbox (no eval) |
| S7.8 | Field permission bypass | کاربر فیلد فقط-read را ویرایش کند | 403 |
| S7.9 | Snapshot tampering | تغییر payload_version | reject |

### 7.4. Performance Test (P0)
| Metric | SLA |
|---|---|
| رندر ۵۰ فیلد | < ۱۰۰ms |
| رندر ۲۰۰ فیلد | < ۳۰۰ms |
| Validate ۱۰۰ فیلد | < ۵۰ms |
| Computed recalc | < ۲۰ms per change |
| Submit با ۱۰۰ فیلد | < ۵۰۰ms |
| lookup با ۱۰K نتایج | < ۳۰۰ms (with limit) |

### 7.5. Regression Test (P0)
- تغییر schema published نباید رکوردهای قدیمی را خراب کند (snapshot).
- اضافه‌کردن field جدید optional نباید validation رکوردهای قدیمی را بشکند.
- حذف field از schema نباید payload رکوردهای قدیمی را پاک کند.
- تغییر نوع فیلد (text → number) باید migration راهنمایی کند.

### 7.6. UAT (P0)
- کاربر می‌تواند فرم را به‌راحتی پر کند.
- خطاها به‌صورت زیر هر فیلد نشان داده می‌شوند (نه alert).
- فیلدهای مخفی واقعاً مخفی‌اند.
- ذخیره موقت در صورت قطع اینترنت.
- چاپ فرم تمیز.

---

## ۸. Reports

**فایل‌ها**: `pages/reports/*.tsx`, `services/dynamicReports.ts`, `services/reportDefinitions.ts`, `services/reportTemplates.ts`, `utils/pdfExport.ts`, `utils/excelExport.ts`

### 8.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F8.1 | ثبت گزارش با payload | رکورد + tracking code |
| F8.2 | نمایش لیست گزارش‌ها | pagination + filter |
| F8.3 | ویرایش گزارش (در صورتی که مجاز) | update + version bump |
| F8.4 | حذف گزارش | soft delete + audit |
| F8.5 | Export PDF | خروجی تمیز RTL |
| F8.6 | Export Excel | با header و نوع داده درست |
| F8.7 | Export CSV | comma-separated، UTF-8 BOM |
| F8.8 | Filter بر اساس تاریخ | range شمسی |
| F8.9 | Filter بر اساس کاربر | فقط گزارش‌های آن کاربر |
| F8.10 | Search در subject/body | ilike |
| F8.11 | Print template | با logo و header |
| F8.12 | Dynamic report با query cell | مقدار از SQL |
| F8.13 | Report با chart | recharts رندر |
| F8.14 | Report با group by | aggregate |
| F8.15 | Report با parameter | فرم پارامتر + اعمال |

### 8.2. Integration Test (P1)
- با **Dynamic Forms**: report payload از form engine.
- با **Workflow**: submit report → workflow approval.
- با **Template Engine**: layout با template.
- با **Notification**: report submitted → notification به approver.
- با **Cartable**: report در کارتابل بررسی قرار گیرد.
- با **Audit**: هر export در audit log.

### 8.3. Security Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| S8.1 | دسترسی به report دیگر کاربر | 403 (RLS) |
| S8.2 | SQL injection در filter | parameterized |
| S8.3 | `exec_read_only_query` با `SELECT password_hash` | allowlist block |
| S8.4 | Export داده‌های غیرمجاز | RLS روی source table |
| S8.5 | Template injection | sanitize |
| S8.6 | File download IDOR | signed URL یا RLS |
| S8.7 | Mass export abuse | rate limit |

### 8.4. Performance Test (P1)
| Metric | SLA |
|---|---|
| لیست ۱۰۰ report | < ۵۰۰ms |
| Export PDF با ۵۰ صفحه | < ۵s |
| Export Excel با ۱۰K ردیف | < ۸s |
| Report با query سنگین | < ۳s (با MV) |
| Filter روی ۱M report | < ۱s (GIN index) |

### 8.5. Regression Test (P0)
- تغییر template نباید گزارش‌های قدیمی را خراب کند (snapshot).
- تغییر schema فرم نباید گزارش‌های قدیمی را بشکند.
- Export PDF باید در همه مرورگرها یکسان باشد.
- Tracking code فرمت ثابت می‌ماند.

### 8.6. UAT (P1)
- کاربر می‌تواند گزارش روزانه خود را ثبت کند.
- مدیر می‌تواند همه گزارش‌ها را در یک لیست ببیند.
- خروجی Excel قابل ارائه به مدیریت.
- چاپ PDF تمیز و قابل فهم.

---

## ۹. Cartable/Workflow

**فایل‌ها**: `services/workflowEngine.ts`, `services/workflowDefinitions.ts`, `services/entityWorkflow.ts`, `services/cartableQueries.ts`, `services/cartableReads.ts`, `pages/workflow/Inbox.tsx`, `pages/workflow/WorkflowDesigner.tsx`

### 9.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F9.1 | شروع فرآیند | cartable_item + tracking_code + workflow_history |
| F9.2 | انتقال مرحله با action | step_change + audit |
| F9.3 | انتقال با comment | comment در history |
| F9.4 | انتقال با attachment | ذخیره + link در history |
| F9.5 | Parallel branches (آینده) | چند step همزمان |
| F9.6 | Reassign توسط admin | assignee change + history |
| F9.7 | Filter cartable بر اساس status | درست |
| F9.8 | Filter بر اساس module | درست |
| F9.9 | Search در title | ilike |
| F9.10 | نمایش history | به ترتیب زمانی |
| F9.11 | Mark as read | cartable_item_reads |
| F9.12 | Workflow designer | ایجاد/ویرایش workflow definition |
| F9.13 | Publish workflow | version + is_published |
| F9.14 | Condition-based routing | اولین match برنده |
| F9.15 | FINISH | status=completed + event |

### 9.2. Integration Test (P1)
- با **Notification Engine**: step_changed → notification (از طریق Bus، نه مستقیم — این یک retrofit است).
- با **Dynamic Forms**: data در cartable از form payload.
- با **Security Engine**: userCanPerformWorkflowAction.
- با **Rule Engine**: rule روی step_changed (مثلاً escalation).
- با **Report Engine**: cartable history قابل report.
- با **Messages**: ارسال پیام به initiate بعد از FINISH.

### 9.3. Security Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| S9.1 | انجام action بدون مجوز | 403 |
| S9.2 | دیدن cartable کاربر دیگر | 403 (RLS) |
| S9.3 | Injection در comment | sanitize |
| S9.4 | Tampering history | history immutable |
| S9.5 | Reassign توسط غیر-admin | 403 |
| S9.6 | Workflow definition tampering | only admin |
| S9.7 | Bypass via API | مستقیم `PATCH /cartable_items` بدون action | 403 |

### 9.4. Performance Test (P1)
| Metric | SLA |
|---|---|
| شروع workflow | < ۳۰۰ms |
| انتقال مرحله | < ۵۰۰ms |
| لیست cartable ۱۰۰ آیتم | < ۴۰۰ms |
| Filter + sort ۱۰K آیتم | < ۸۰۰ms |
| Workflow route resolve | < ۱۰ms |

### 9.5. Regression Test (P0)
- تغییر workflow definition نباید cartable_items قدیمی را بشکند (snapshot نسخه در item).
- اضافه‌کردن step نباید جریان‌های در حال اجرا را متوقف کند.
- حذف یک action از تعریف نباید روی history تأثیر بگذارد.

### 9.6. UAT (P0)
- کاربر در کارتابل خود، آیتم‌های منتظر را می‌بیند.
- می‌تواند یک آیتم را تأیید/رد کند.
- مدیر می‌تواند workflow جدید طراحی و publish کند.
- تاریخچه هر آیتم قابل مشاهده است.

---

## ۱۰. Admin Panel

**فایل‌ها**: `pages/admin/AdminPanel.tsx`, `pages/admin/AdminForms.tsx`, `pages/admin/useAdminLogic.ts`, `pages/admin/AccessManagement.tsx`, `services/accessControl.ts`, `config/permissionCatalog.ts`

### 10.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F10.1 | ایجاد کاربر | رکورد در `app_users` + password hash |
| F10.2 | ویرایش کاربر | update + audit |
| F10.3 | غیرفعال‌کردن کاربر | `is_active=false` + session revoke |
| F10.4 | Reset password | `is_default_password=true` + random |
| F10.5 | Assign نقش | role change |
| F10.6 | ایجاد گروه | group record |
| F10.7 | افزودن کاربر به گروه | group_members |
| F10.8 | Assign permission به گروه | group_permissions |
| F10.9 | Override permission برای کاربر | user_permission_overrides |
| F10.10 | Synchronize permission catalog | upsert به DB |
| F10.11 | مشاهده audit log | list + filter |
| F10.12 | مشاهده software errors | list + filter |
| F10.13 | تغییر تنظیمات سیستم | system_config |
| F10.14 | Backup DB | trigger script |
| F10.15 | Form design | create + publish version |

### 10.2. Integration Test (P1)
- با **Security Engine**: تغییر permission باید cache را invalidate کند.
- با **Auth**: disable کاربر باید session او را revoke کند.
- با **Notification**: reset password → notification به کاربر.
- با **Audit**: همه اکشن‌های admin در audit log.

### 10.3. Security Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| S10.1 | Non-admin دسترسی | 403 |
| S10.2 | Privilege escalation | کاربر عادی خودش را admin کند | 403 |
| S10.3 | Mass assign role | `PATCH /app_users/me {role:'admin'}` | ignore role field |
| S10.4 | Reset password به رمز ضعیف | enforce policy |
| S10.5 | SQL injection در جستجوی کاربر | parameterized |
| S10.6 | Audit log tampering | 403 |
| S10.7 | Bootstrap admin bypass | `admin/admin` در production | block + alert |

### 10.4. Performance Test (P1)
| Metric | SLA |
|---|---|
| لیست ۱۰۰ کاربر | < ۵۰۰ms |
| لیست ۱۰K کاربر (paged) | < ۸۰۰ms |
| Permission sync | < ۲s |
| Audit log query ۱M رکورد | < ۲s (with index) |

### 10.5. Regression Test (P0)
- تغییر permission catalog نباید overrideهای موجود را پاک کند.
- Migration نباید admin را به user تنزل دهد.
- Reset admin نباید سایر کاربران را عوض کند.

### 10.6. UAT (P1)
- admin می‌تواند کاربر جدید اضافه کند.
- admin می‌تواند نقش‌ها و دسترسی‌ها را مدیریت کند.
- admin می‌تواند audit log را ببیند.
- تغییرات admin فوراً برای کاربران اعمال می‌شود (در session بعدی).

---

## ۱۱. Settings

**فایل‌ها**: `pages/core/Settings.tsx`, `utils/colorTheme.ts`, `config/colorThemes.ts`, `services/userPreferences.ts`, `contexts/UserContext.tsx`

### 11.1. Functional Test (P2)
| # | سناریو | مورد انتظار |
|---|---|---|
| F11.1 | تغییر تم رنگی | UI apply |
| F11.2 | Dark mode toggle | theme switch |
| F11.3 | Snow mode toggle | effect toggle |
| F11.4 | تغییر font size (در آینده) | apply |
| F11.5 | Save preferences | persist در `user_preferences` |
| F11.6 | Load در login بعدی | apply از DB |
| F11.7 | Reset to default | return |
| F11.8 | Language toggle (fa/en) | i18n apply |
| F11.9 | Change avatar | upload + preview |
| F11.10 | Column preferences | save per table |

### 11.2. Integration Test (P2)
- با **UserContext**: تغییر باید فوراً در کل اپ apply شود.
- با **Dynamic Forms**: column preferences در SmartTable.
- با **Storage**: avatar در bucket.

### 11.3. Security Test (P2)
| # | سناریو | مورد انتظار |
|---|---|---|
| S11.1 | Avatar upload با PHP | reject mime |
| S11.2 | Avatar size > 5MB | reject |
| S11.3 | Preference tampering دیگران | RLS per-user |
| S11.4 | XSS در avatar filename | sanitize |

### 11.4. Performance Test (P2)
| Metric | SLA |
|---|---|
| Theme apply | < ۱۰۰ms (no flicker) |
| Save preference | < ۳۰۰ms |
| Load preferences در startup | < ۲۰۰ms |

### 11.5. Regression Test (P2)
- تغییر تم نباید state فرم‌های در حال پر را از بین ببرد.
- Dark mode در همه صفحات درست اعمال شود.
- Migration تم نباید تنظیمات کاربران را پاک کند.

### 11.6. UAT (P2)
- کاربر می‌تواند تم دلخواه خود را انتخاب کند.
- تنظیمات در login بعدی حفظ می‌شود.
- Dark mode قابل فهم و با کنتراست کافی.

---

## ۱۲. Messages

**فایل‌ها**: `services/messaging.ts`, `pages/workflow/Messages.tsx`

### 12.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F12.1 | ارسال پیام به کاربر | message insert + در inbox گیرنده |
| F12.2 | ارسال به ALL | همه دریافت |
| F12.3 | ارسال به GROUP (role) | اعضا role دریافت |
| F12.4 | ارسال با attachment | فایل ذخیره + link |
| F12.5 | reply | thread (در آینده) یا reference |
| F12.6 | forward | copy به گیرنده جدید |
| F12.7 | Mark as read | `read_by` array اضافه |
| F12.8 | تعداد unread | صحیح |
| F12.9 | جستجو در subject/body | ilike |
| F12.10 | delete (soft) | `deleted_by_sender` یا `deleted_by_receiver` |
| F12.11 | Sent box | لیست پیام‌های ارسالی |
| F12.12 | Polling unread | refresh هر ۳۰s |

### 12.2. Integration Test (P1)
- با **Notification**: پیام جدید → notification (در V2 از طریق Bus).
- با **Workflow**: workflow می‌تواند پیام بفرستد (اما نه مستقیم — از طریق Bus + Notification).
- با **Auth**: فقط sender/recipient می‌بیند.
- با **File Storage**: attachment.

### 12.3. Security Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| S12.1 | خواندن پیام دیگران | 403 (RLS) |
| S12.2 | Spoof sender | server overrides from session |
| S12.3 | Mass spam | rate limit |
| S12.4 | XSS در body | sanitize (نه dangerouslySetInnerHTML) |
| S12.5 | Attachment malware | mime + scan (در آینده) |
| S12.6 | IDOR با `?id=...` | 403 |

### 12.4. Performance Test (P1)
| Metric | SLA |
|---|---|
| Send message | < ۳۰۰ms |
| Inbox ۱۰۰ پیام | < ۴۰۰ms |
| Unread count | < ۱۰۰ms |
| Search در ۱۰K پیام | < ۵۰۰ms (GIN) |

### 12.5. Regression Test (P0)
- پس از فعال‌سازی RLS per-user، کاربر فقط پیام‌های خودش را می‌بیند (retrofit از C3).
- ارسال به ALL نباید در sent box همه ظاهر شود.
- delete توسط sender نباید از inbox گیرنده پاک کند.

### 12.6. UAT (P1)
- کاربر می‌تواند به همکار پیام بدهد.
- می‌تواند فایل ضمیمه کند.
- زنگ پیام‌های خوانده‌نشده را می‌بیند.
- می‌تواند تاریخچه را جستجو کند.

---

## ۱۳. Notes

**فایل‌ها**: `pages/workflow/Notes.tsx`, `hooks/useNoteReminders.ts`, `utils/normalizeNoteTags.ts`, `utils/noteReminderAlert.ts`

### 13.1. Functional Test (P1)
| # | سناریو | مورد انتظار |
|---|---|---|
| F13.1 | ایجاد یادداشت | رکورد در `personal_notes` |
| F13.2 | ویرایش | update + audit |
| F13.3 | حذف | soft delete |
| F13.4 | Tag | `#tag` parse + filter |
| F13.5 | Set reminder | `reminder_at` set |
| F13.6 | Reminder alert | notification در زمان رسیده |
| F13.7 | Dismiss reminder | `dismissed=true` |
| F13.8 | Snooze | reminder_at++ |
| F13.9 | Search در content | ilike |
| F13.10 | Filter بر اساس tag | in |
| F13.11 | Pin | در ابتدای لیست |
| F13.12 | Color | apply |
| F13.13 | Attach link | clickable |

### 13.2. Integration Test (P1)
- با **Notification**: reminder → notification.
- با **Auth**: فقط owner می‌بیند.
- با **Audit**: تغییرات در audit.

### 13.3. Security Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| S13.1 | خواندن یادداشت دیگران | 403 (RLS per-user — retrofit از C3) |
| S13.2 | XSS در content | sanitize |
| S13.3 | Reminder spam | rate limit |
| S13.4 | Tag injection | sanitize |
| S13.5 | Reminder در آینده دور (سال ۹۹۹۹) | validation |

### 13.4. Performance Test (P2)
| Metric | SLA |
|---|---|
| لیست ۱۰۰ یادداشت | < ۳۰۰ms |
| Search در ۱K یادداشت | < ۲۰۰ms (GIN) |
| Reminder check (cron) | < ۱s برای ۱۰K reminder |

### 13.5. Regression Test (P0)
- پس از فعال‌سازی RLS per-user (که در V1 غیرفعال بود)، یادداشت‌ها فقط برای owner قابل دسترس‌اند.
- تغییر tag format نباید یادداشت‌های قدیمی را بشکند.

### 13.6. UAT (P1)
- کاربر می‌تواند یادداشت شخصی بگیرد.
- یادآور در زمان مقرر ظاهر می‌شود.
- می‌تواند با tag سازماندهی کند.
- یادداشت‌های شخصی فقط برای خودش.

---

## ۱۴. Inventory

**فایل‌ها**: `pages/supply/Inventory.tsx`, `pages/supply/PartRequests.tsx`, `pages/supply/PurchaseRequests.tsx`, `pages/supply/FactoryExit.tsx`

### 14.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F14.1 | ثبت part جدید | رکورد در `parts` |
| F14.2 | ویرایش part | update |
| F14.3 | حذف part (با موجودی صفر) | soft delete |
| F14.4 | حذف part (با موجودی > 0) | block + warning |
| F14.5 | ثبت انبار | warehouse record |
| F14.6 | انتقال بین انبار | stock_move |
| F14.7 | ثبت ورودی | `quantity += x` |
| F14.8 | ثبت خروجی | `quantity -= x` (با validation >= 0) |
| F14.9 | Low stock alert | `quantity < reorder_point` → notification |
| F14.10 | Reorder request | purchase_request auto (در آینده) |
| F14.11 | Part request از WO | link + decrease |
| F14.12 | Search در parts | ilike |
| F14.13 | Filter بر اساس category | in |
| F14.14 | Stock report | aggregate per warehouse |
| F14.15 | Export Excel | با columns درست |

### 14.2. Integration Test (P1)
- با **Work Orders**: attach part → decrease stock.
- با **Cost Tracking**: unit_price از parts می‌آید.
- با **Notification**: low stock → notification.
- با **Rule Engine**: rule روی low stock → purchase request (آینده).
- با **Audit**: هر stock move در audit.

### 14.3. Security Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| S14.1 | دسترسی غیرمجاز | 403 (`supply:inventory:read`) |
| S14.2 | Negative stock | validation reject |
| S14.3 | Tamper quantity مستقیم | server computed |
| S14.4 | SQL injection در filter | parameterized |
| S14.5 | Stock move بدون reason | validation |
| S14.6 | Delete part با history | block (referential integrity) |

### 14.4. Performance Test (P1)
| Metric | SLA |
|---|---|
| لیست ۱K parts (paged) | < ۵۰۰ms |
| Search در ۱۰K parts | < ۳۰۰ms (GIN) |
| Stock move | < ۲۰۰ms |
| Low stock query | < ۲۰۰ms (partial index) |
| Stock report | < ۲s (MV) |

### 14.5. Regression Test (P0)
- تغییر `unit_price` نباید رکوردهای قبلی را عوض کند (snapshot price در stock_move).
- تغییر `reorder_point` نباید alert‌های قبلی را بازتولید کند.
- Migration نباید موجودی را صفر کند.

### 14.6. UAT (P1)
- انباردار می‌تواند موجودی را ببیند.
- تکنسین می‌تواند قطعه درخواست کند.
- مدیر تأمین می‌تواند درخواست خرید تولید کند.
- گزارش موجودی به تفکیک انبار قابل دریافت.

---

## ۱۵. Pagination

**فایل‌ها**: `hooks/useServerTable.ts`, `components/SmartTable.tsx`, `hooks/useServerTable.ts`

### 15.1. Functional Test (P0)
| # | سناریو | مورد انتظار |
|---|---|---|
| F15.1 | صفحه ۱ با pageSize ۲۰ | ۲۰ ردیف + total count |
| F15.2 | Next page | ردیف‌های ۲۱-۴۰ |
| F15.3 | Prev page | ردیف‌های ۱-۲۰ |
| F15.4 | Jump to page ۵ | ردیف‌های ۸۱-۱۰۰ |
| F15.5 | Change page size | recalc |
| F15.6 | Sort by column asc | order apply |
| F15.7 | Sort desc | order apply |
| F15.8 | Multi-column sort (آینده) | composite order |
| F15.9 | Search debounce | ۳۰۰ms wait |
| F15.10 | Column filter | apply |
| F15.11 | Combined filter + sort + search | همه اعمال |
| F15.12 | Empty result | پیام «موردی یافت نشد» |
| F15.13 | Total > ۱۰۰K | pagination کار می‌کند (نه client-side) |
| F15.14 | Column visibility toggle | hide/show |
| F15.15 | Column order drag | reorder + persist |

### 15.2. Integration Test (P1)
- با **Auth**: RLS در query اعمال.
- با **Audit**: تغییر column preferences در `user_column_preferences`.
- با **Dynamic Forms**: column config از form definition.
- با **Reports**: export با همان filter/sort.

### 15.3. Security Test (P1)
| # | سناریو | مورد انتظار |
|---|---|---|
| S15.1 | pageSize > ۱۰۰۰ | reject (max cap) |
| S15.2 | offset منفی | reject |
| S15.3 | Sort column injection | allowlist |
| S15.4 | Filter column injection | allowlist |
| S15.5 | Data leakage از صفحه دیگر | RLS در query |

### 15.4. Performance Test (P0)
| Metric | SLA |
|---|---|
| صفحه ۱ با ۲۰ ردیف از ۱M | < ۳۰۰ms (with keyset/offset+limit) |
| صفحه ۵۰K | < ۵۰۰ms (keyset pagination پیشنهادی برای deep) |
| Count total | < ۲۰۰ms (cache یا estimate) |
| Search با debounce | < ۵۰۰ms بعد از توقف تایپ |
| Sort روی ۱M ردیف | < ۱s (with index) |

### 15.5. Regression Test (P0)
- تغییر column set نباید preferences کاربر را پاک کند.
- Deep pagination (page ۱۰۰K) نباید OOM بدهد.
- تغییر default page size نباید bookmarkها را بشکند.

### 15.6. UAT (P2)
- کاربر می‌تواند در صفحات حرکت کند.
- می‌تواند تعداد ردیف در هر صفحه را تنظیم کند.
- مرتب‌سازی روی هر ستون کار می‌کند.
- جستجو سریع است.
- preferences کاربر حفظ می‌شود.

---

## ۱۶. تست‌های Cross-Module (End-to-End Flows)

این بخش فلش‌های کامل کاربری را پوشش می‌دهد که چند ماژول را درگیر می‌کنند.

### 16.1. Flow: ثبت گزارش شیفت → تأیید → بایگانی (P0)
1. کاربر login (Auth)
2. فرم گزارش شیفت را پر می‌کند (Dynamic Forms)
3. submit → گزارش ثبت (Reports) + workflow start (Workflow)
4. در کارتابل مدیر شیفت ظاهر (Cartable)
5. مدیر notification دریافت (Notifications)
6. مدیر تأیید → status change (Workflow) + cost calc (Cost Tracking)
7. گزارش در KPIs (KPIs) و گزارش‌های ماهانه (Reports) ظاهر
8. کاربر ابتدا notification دریافت

**تست‌های کلیدی**:
- تراکنش اتمیک در ۳-۴
- Audit log در ۳، ۶
- Snapshot در ۲

### 16.2. Flow: PM خودکار (P0)
1. cron روزانه اجرا (PM Scheduler)
2. scheduleهای سررسید → WO تولید (Work Orders)
3. WO → notification به تکنسین (Notifications)
4. تکنسین WO را در کارتابل می‌بیند (Cartable)
5. انجام → status=Completed + cost calc (Cost Tracking)
6. KPI به‌روز (KPIs)

### 16.3. Flow: درخواست قطعه → خرید (P1)
1. تکنسین در WO، part request (Inventory)
2. اگر موجودی کم → low stock alert (Notifications)
3. Rule Engine trigger: rule «low stock → purchase_request» (Rule Engine)
4. در کارتابل تأمین (Cartable)
5. مدیر تأمین تأیید → purchase order (Inventory)
6. پیام به تأمین‌کننده (Messages — آینده)

### 16.4. Flow: قفل شدن حساب → بازیابی (P0)
1. کاربر ۵ بار رمز اشتباه (Auth)
2. Lockout → `auth.lockout.v1` (Event Bus)
3. Rule Engine: rule «lockout → notify admin» (Rule Engine)
4. admin notification (Notifications)
5. admin در پنل، unlock (Admin Panel)
6. کاربر login می‌کند (Auth)

---

## ۱۷. تست‌های Non-Functional

### 17.1. Performance — Load (P1)
- ۱۰۰ کاربر همزمان، هر کدام ۵ req/s → ۵۰۰ RPS sustainable.
- ۵۰۰ کاربر همزمان، spike → SLA breach < ۵%.
- Page load first byte < ۲۰۰ms.

### 17.2. Performance — Stress (P2)
- ۱۰۰۰ کاربر → identify bottleneck.
- Memory leak: ۲۴ ساعت اجرا با ۱۰۰ کاربر، heap < ۵۰۰MB.

### 17.3. Reliability (P1)
- Uptime 99.5% (برنامه روزانه).
- Recovery time < ۵ دقیقه پس از crash.
- Backup restore RPO < ۲۴ ساعت، RTO < ۱ ساعت.

### 17.4. Compatibility (P2)
- مرورگرها: Chrome ۱۰۰+, Firefox ۱۰۰+, Edge ۱۰۰+, Safari ۱۵+.
- دستگاه‌ها: desktop ۱۲۸۰+, tablet ۷۶۸+, mobile (responsive اما P3).
- OS: Windows ۱۰+, macOS ۱۱+, Android ۱۰+, iOS ۱۴+.

### 17.5. Accessibility (P2)
- کنتراست AA.
- Keyboard navigation در فرم‌ها.
- Screen reader labels برای فیلدها.
- RTL در تمام صفحات.

### 17.6. Localization (P1)
- همه متن‌ها فارسی.
- تاریخ شمسی (`getShamsiDate`).
- اعداد فارسی در نمایش (نه در storage).
- ارقام با comma جدا شده.

---

## ۱۸. اتوماسیون تست — Roadmap

### 18.1. Phase 1: Unit (هفته ۱-۲)
- راه‌اندازی Vitest با coverage threshold (۶۰%).
- Unit tests برای: `validateDynamicForm`, `fieldConditions`, `expressionEngine`, `workflowEngine.evaluateCondition`, `password-auth`.
- CI: هر PR باید unit pass شود.

### 18.2. Phase 2: Integration (هفته ۳-۴)
- Test DB با seed deterministic.
- Integration tests برای: auth flow، form submit، workflow transition.
- CI: nightly.

### 18.3. Phase 3: E2E (هفته ۵-۶)
- Playwright با seed data.
- Smoke: login + dashboard + یک report submit + logout.
- Regression: ۵ فلش کلیدی از بخش ۱۶.

### 18.4. Phase 4: Security (هفته ۷-۸)
- OWASP ZAP scan nightly.
- `sqlmap` روی endpoints پراستفاده.
- Manual pentest قبل از go-live.

### 18.5. Phase 5: Performance (هفته ۹-۱۰)
- `k6` baseline برای ۵ endpoint کلیدی.
- `autocannon` برای auth.
- Long-run ۲۴ ساعته.

### 18.6. Phase 6: UAT (هفته ۱۱)
- Product Owner سناریوهای UAT را اجرا.
- Bug tracking در GitHub Issues.
- Sign-off قبل از go-live.

---

## ۱۹. چک‌لیست Go-Live

قبل از go-live، همه موارد زیر باید ✓ شوند:

### 19.1. Functional
- [ ] همه تست‌های P0 در بخش ۱-۱۵ pass.
- [ ] ۵ فلش Cross-Module در بخش ۱۶ pass.
- [ ] Smoke test daily pass.

### 19.2. Security
- [ ] OWASP ZAP بدون Critical/High.
- [ ] RLS per-user روی همه owner-scoped tables فعال.
- [ ] Secret rotation انجام شده (JWT, Google API, postgres password).
- [ ] No secrets in frontend bundle.
- [ ] CSP header در nginx.
- [ ] CORS whitelist (نه `*`).

### 19.3. Performance
- [ ] ۱۰۰ کاربر load test با SLA قابل قبول.
- [ ] MVهای dashboard به‌روز.
- [ ] Index‌های کلیدی موجود.
- [ ] Lazy loading همه صفحات.

### 19.4. Reliability
- [ ] Backup nightly + restore test.
- [ ] Health check endpoint.
- [ ] Log rotation.
- [ ] Monitoring + alerting.

### 19.5. Documentation
- [ ] USER_GUIDE به‌روز.
- [ ] ADMIN_GUIDE موجود.
- [ ] Deployment guide تست شده.
- [ ] Disaster recovery plan.

### 19.6. UAT
- [ ] Product Owner sign-off.
- [ ] Training video برای کاربران نهایی.
- [ ] Support channel تعریف شده.

---

## ۲۰. مراجع

- `docs/ARCHITECTURE_MANIFESTO_V2.md` — مانیفست معماری ۱۰ موتوره
- `docs/ARCHITECTURE_MANIFESTO.md` — V1 (historical)
- `docs/AUDIT_REPORT.md` — گزارش ممیزی تخصصی (شامل ۵ Critical و ۷ High)
- `docs/PHASE0_AUDIT.md` — ممیزی کامل سیستم
- `scripts/smoke-test-api.mjs` — smoke test موجود
- `vitest.config.ts` — پیکربندی Vitest موجود
- `package.json` — scripts برای test/lint/build

---

**پایان Test Plan**
