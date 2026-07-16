# گزارش RC1 — Enterprise Stabilization Phase

> ۴ ممیز تخصصی موازی، ۸ فاز کامل
> تاریخ: RC1 Audit

---

## ۱. Regression Audit (Phase 1)

### ۱۵ مورد بررسی شد

| # | دسته | یافته | شدت |
|---|------|-------|------|
| ۱ | Build Blocker | `html2pdf.js@^0.14.0` نسخه ناموجود — `npm install` fail | 🔴 Critical |
| ۲ | Type Safety | ۴۷۴ `any` در ۶۰ فایل، TS strict خاموش، ESLint gutted | 🔴 Critical |
| ۳ | Race Condition | `useServerTable` refetch storm — `opts.searchColumns` در deps با inline array | 🔴 Critical |
| ۴ | Memory Leak | `SplashScreen` setTimeout بدون cleanup، debounce بدون cleanup | 🟠 High |
| ۵ | Naming Collision | دو `shouldShowField` با رفتار متفاوت | 🟠 High |
| ۶ | Duplicate Code | `scripts/lib/` کپی `scripts/server/lib/` با diverge (۲ جدول کمتر) | 🟠 High |
| ۷ | Security | IDOR در fallback changePassword، permission bypass روی خطای شبکه | 🔴 Critical |
| ۸ | Console | ۴۸ فایل با `console.error` در production | 🟡 Medium |
| ۹ | Dead Code | `dbSchema.ts`، `constants.ts`، `supabaseClient.ts` (قبلاً حذف شد) | 🟢 Low |

---

## ۲. Technical Debt (Phase 4)

### ۳۳ مورد شناسایی شد

| سطح | تعداد | مهم‌ترین‌ها |
|------|-------|------------|
| 🔴 Critical | ۷ | T1: refetch storm، T2: IDOR fallback، T3: permission bypass، T4: auth fallback ناامن، T5: html2pdf ناموجود، T6: strict mode خاموش، T7: eslint gutted |
| 🟠 High | ۹ | T8: duplicate scripts/lib، T9: memory leak، T10: context بدون memo، T11: naming collision، T12: dynamic import بدون catch |
| 🟡 Medium | ۹ | T17: workflowStore facade، T18: console.error spam، T19: ErrorBoundary leak |
| 🟢 Low | ۸ | T26: dead deps، T27: deprecated stubs، T28: wildcard @google/genai |

### اولویت رفع
- **P0 (قبل از RC1)**: T1, T2, T3, T4, T5, T8
- **P1 (هفته اول RC1)**: T9, T10, T11, T12, T13, T16
- **P2 (فاز بعدی)**: T6, T7, T15, T17, T23

---

## ۳. Architecture Validation (Phase 2)

### ۱۲ موتور بررسی شد

| # | موتور | کامل | یافته بحرانی |
|---|-------|------|--------------|
| ۱ | Dynamic Form Engine | ۸۵٪ | دو موتور رندر موازی، permissions در UI پیاده نشده |
| ۲ | Workflow Engine | ۸۰٪ | notifyStepParticipants مستقیم messages صدا می‌زند (coupling) |
| ۳ | Report Engine | ۷۰٪ | ReportTemplateDataset.source بدون allowlist = حفره امنیتی |
| ۴ | Notification Engine | ۶۰٪ | **createNotification هیچ‌کجا صدا زده نمی‌شود** — موتور بدون فرستنده |
| ۵ | Cost Engine | ۷۵٪ | hourly_rate در JSON نه جدول مرجع = historic cost ناپایدار |
| ۶ | KPI Engine | ۸۵٪ | total_breakdowns شامل PM = MTBF نادرست |
| ۷ | PM Scheduler | ۵۰٪ | **باگ قطعی**: next_run_date = today → infinite loop |
| ۸ | Authentication | ۸۵٪ | fallback RPC session token صادر نمی‌کند |
| ۹ | Authorization | ۷۵٪ | **default-open**: effectivePermissions == null یعنی دسترسی کامل |
| ۱۰ | Pagination | ۸۵٪ | fallback limit(15000) = memory leak |
| ۱۱ | Versioning | ۴۰٪ | **جداول versioning در ALLOWED_TABLES نیستند** → 403 silent |
| ۱۲ | Snapshot | ۲۰٪ | **هیچ ستون snapshot در runtime پر نمی‌شود** — dead code |

---

## ۴. Metadata Review (Phase 3)

پروژه **۶۰٪ metadata-driven، ۴۰٪ hard-coded** است.

### بزرگ‌ترین فایل‌های hard-coded:

| فایل | خط | توضیح |
|------|-----|--------|
| `features/reports/presets/shift/` | ۲۱۱۳ | موتور رندر legacy شیفت، هم‌پوشانی با SHIFT_LIKE_PRESET |
| `pages/reports/ProductionReportTabs.tsx` | ۱۷۹۰ | QUALITY_PARAM_KEYS و LAB_PARAM_COLUMN تکراری |
| `pages/maintenance/WorkOrders.tsx` | ۱۰۴۴ | کامپوننت اختصاصی مستقیم به DB |
| `pages/hse/PermitToWork.tsx` | — | HAZARDS/PRECAUTIONS داخل کامپوننت |
| `pages/hr/Missions.tsx` | — | TRANSPORT_OPTIONS هاردکد |
| `pages/engineering/Meetings.tsx` | — | MEETING_ROLES هاردکد |

---

## ۵. Architecture Manifest V2 (Phase 5)

۱۰ موتور با تعریف کامل در `docs/ARCHITECTURE_MANIFESTO_V2.md`:

1. **Metadata Registry** — مرکز واحد metadata
2. **Dynamic Form Engine** — رندر + validation + snapshot
3. **Workflow Engine** — فقط state، side-effects از طریق Bus
4. **Rule Engine** — trigger از Bus، action catalog بسته
5. **Event Bus** — at-least-once، trace_id، DLQ
6. **Expression Engine** — واحد (حذف triplication)
7. **Report Engine** — Query Builder با allowlist
8. **Template Engine** — مستقل، HTML sanitization
9. **Notification Engine** — multi-channel atomicity
10. **Security Engine** — defense-in-depth، deny-by-default

---

## ۶. Dependency Matrix (Phase 6)

| موتور | وضعیت | وابستگی کلیدی |
|-------|-------|---------------|
| Metadata Registry | 🔴 آینده | metadata در ۷ جدول پراکنده |
| Dynamic Form Engine | 🟢 فعال | ← Workflow, Expression, Rule, Security |
| Workflow Engine | 🟢 فعال | → cartable_items, messages (coupling!) |
| Rule Engine | 🟡 بخشی | دو پیاده‌سازی موازی conditions |
| Event Bus | 🔴 نبود | فقط Browser CustomEvent |
| Expression Engine | 🟢 فعال | بدون eval، ۸ تابع |
| Report Engine | 🟢 فعال | ۸ جدول + ۵ RPC |
| Template Engine | 🟡 بخشی | Design کامل، PDF ناقص |
| Notification Engine | 🟢 فعال | دو سیستم موازی (messages + notifications) |
| Security Engine | 🟢 فعال | ۴ لایه defense-in-depth |

---

## ۷. Enterprise Readiness (Phase 7)

| محور | آماده؟ | زمان تخمینی |
|------|--------|-------------|
| ۵۰K تجهیز | 🟡 بخشی | ۲-۳ هفته (virtualization + composite indexes) |
| ۵۰۰ کاربر همزمان | 🟡 بخشی | ۲-۳ هفته (PgBouncer + Redis + read replica) |
| ۱۰M رکورد | 🔴 خیر | ۱-۲ هفته (partitioning + cursor pagination) |
| چند کارخانه | 🔴 خیر | ۳-۴ هفته (factory_id روی ۳۰ جدول + RLS) |
| چند شرکت | 🔴 خیر | ۶-۸ هفته (tenant isolation) |
| چند زبان | 🔴 خیر | ۸-۱۲ هفته (i18next + ۵۰۰۰+ string) |
| چند تقویم | 🔴 خیر | ۴-۶ هفته (calendar abstraction) |
| چند واحد پول | 🔴 خیر | ۲-۳ هفته (currencies/fx_rates) |
| چند Time Zone | 🟡 بخشی | ۲-۳ هفته (TZ selector) |
| **کل** | — | **۳۰-۴۶ هفته (۷-۱۱ ماه)** |

---

## ۸. Test Plan (Phase 8)

۱۵ ماژول × ۶ دسته تست در `docs/TEST_PLAN.md`:

| ماژول | Functional | Integration | Security | Performance | Regression | UAT |
|-------|-----------|-------------|----------|-------------|------------|-----|
| Authentication | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Work Orders | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| PM Scheduler | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| KPIs | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Cost Tracking | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Notifications | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Dynamic Forms | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Reports | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Cartable/Workflow | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Admin Panel | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Settings | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Messages | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Notes | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Inventory | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Pagination | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## ۹. Release Readiness Score

### امتیاز: **۵۸ از ۱۰۰**

| محور | امتیاز | توضیح |
|------|--------|--------|
| امنیت | ۷۰/۱۰۰ | Policy قوی اما fallback‌های ناامن + default-open |
| معماری | ۵۰/۱۰۰ | موتورها موجود اما coupling زیاد + dead code |
| کارایی | ۶۵/۱۰۰ | Pagination خوب اما ۱۰M رکورد پشتیبانی نمی‌شود |
| کد | ۴۵/۱۰۰ | ۴۷۴ any، strict خاموش، eslint gutted |
| UX | ۷۵/۱۰۰ | Toast + Modal خوب اما skeleton محدود |
| دیتابیس | ۶۰/۱۰۰ | Versioning ساخته شده اما در runtime فعال نیست |
| تست | ۲۰/۱۰۰ | هیچ تست خودکار وجود ندارد |
| Enterprise | ۳۰/۱۰۰ | Multi-tenant/multi-currency/multi-language غایب |

---

## ۱۰. ریسک‌های باقی‌مانده

| # | ریسک | شدت | احتمال |
|---|------|------|--------|
| R1 | Versioning جداول در ALLOWED_TABLES نیست | 🔴 | ۱۰۰٪ |
| R2 | Snapshot در runtime پر نمی‌شود | 🔴 | ۱۰۰٪ |
| R3 | createNotification هیچ‌کجا صدا زده نمی‌شود | 🔴 | ۱۰۰٪ |
| R4 | PM Scheduler infinite loop | 🔴 | بالا |
| R5 | effectivePermissions default-open | 🟠 | بالا |
| R6 | html2pdf.js نسخه ناموجود | 🟠 | ۱۰۰٪ |
| R7 | refetch storm در useServerTable | 🟠 | بالا |
| R8 | duplicate scripts/lib diverge | 🟡 | متوسط |

---

## ۱۱. پیشنهاد نسخه‌های بعدی

### RC1 → RC2 (۱-۲ هفته)
- [ ] رفع ۷ Critical Technical Debt (P0)
- [ ] اضافه‌کردن جداول versioning به ALLOWED_TABLES
- [ ] اتصال snapshot در runtime
- [ ] اتصال createNotification به Workflow
- [ ] رفع PM Scheduler infinite loop
- [ ] رفع html2pdf.js نسخه
- [ ] رفع refetch storm

### RC2 → RC3 (۲-۳ هفته)
- [ ] فعال‌سازی TS strict تدریجی
- [ ] ESLint rules فعال
- [ ] تست‌های خودکار (Vitest)
- [ ] Expression Engine واحد
- [ ] Event Bus MVP

### RC3 → V1.0 (۴-۶ هفته)
- [ ] Metadata Registry
- [ ] Rule Engine
- [ ] Template Engine مستقل
- [ ] Multi-tenant (factory_id)
- [ ] i18n scaffold
- [ ] Cursor pagination

### V1.0 → V2.0 (۶-۱۲ ماه)
- [ ] Multi-currency
- [ ] Multi-timezone
- [ ] Multi-calendar
- [ ] IoT Integration
- [ ] Predictive Maintenance
- [ ] Mobile App

---

## ۱۲. فایل‌های تولیدشده

| فایل | توضیح |
|------|--------|
| `docs/ARCHITECTURE_MANIFESTO_V2.md` | ۱۰ موتور با تعریف کامل |
| `docs/TEST_PLAN.md` | ۱۵ ماژول × ۶ تست |
| `docs/RC1_REPORT.md` | این گزارش |
| `docs/ARCHITECTURE_MANIFESTO.md` | مانیفست V1 (حفظ شده) |
