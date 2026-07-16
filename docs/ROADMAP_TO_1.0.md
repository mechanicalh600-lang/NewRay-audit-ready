# 🗺️ نقشه راه رای‌نو تا نسخه ۱.۰

> ## «We are not building software. We are reducing downtime.»
>
> **— Final CTO Review, Phase 7**
>
> اگر روزی این جمله دیگر برای پروژه صادق نباشد، یعنی NewRay از مأموریت اصلی خودش دور شده است.

---

> **این سند بر اساس اولویت‌های پیشنهادی CTO تنظیم شده.**
>
> CTO گفت: «قبل از نسخه 1.0 فقط روی این موارد کار کنید.»
>
> هر قابلیت جدید باید با Constitution اصل ۷ (Complexity Budget) و اصل ۱۱ (استقلال از ابزار) هماهنگ باشد.

---

## 🎯 اولویت‌های ۱.۰ (به ترتیب CTO)

| # | قابلیت | ADR | فاز | وضعیت |
|---|---|---|---|---|
| ۱ | **Rule Engine** | ADR-018 | RC5-Q1 | 📋 Design Complete |
| ۲ | **Metadata Driven Runtime** | ADR-024 | RC5-Q2 → RC6 | 📋 Design Complete |
| ۳ | **Runtime Fitness Metrics** | ADR-023 | RC5-Q1 | 📋 First version در RC4 |
| ۴ | **Event Replay** | ADR-022 | RC5-Q2 | 📋 Design Complete |
| ۵ | **Bounded Context** | ADR-019 | RC5-Q2 → RC6 | 📋 Design Complete |
| ۶ | **API Versioning** | ADR-020 | RC5-Q1 | 📋 Design Complete |
| ۷ | **Data Migration Strategy** | ADR-021 | RC5-Q2 | 📋 Design Complete |
| ۸ | **Test Coverage ۷۰٪ واقعی** | ADR-009 | RC5-Q1 → RC6 | 📋 v8 provider |

---

## 📅 Timeline پیشنهادی

### RC5-Q1 (ماه ۱-۳)
- **Rule Engine Core** (ADR-018)
  - Expression Engine
  - Rule Registry (در Metadata Kernel)
  - Rule Evaluator
  - Action Executor (via Event Bus)
  - Integration با WorkOrder State Machine
- **API Versioning** (ADR-020)
  - همه endpoint‌ها به `/api/v1/` منتقل شوند
  - apiClient.ts به‌روز شود
- **Runtime Metrics** (ADR-023)
  - `lib/metrics/metrics.ts`
  - `GET /metrics` (Prometheus format)
  - Integration با HTTP handlers
- **Health Check** (ADR-023)
  - `GET /health`، `GET /live`، `GET /ready` ✅ (در RC4 پیاده شد)
- **Test Coverage**
  - v8 provider فعال (در محیط کاربر)
  - threshold به ۶۰/۵۰/۵۵/۶۰ ارتقا
  - هدف: ۶۰٪ روی کد معماری

### RC5-Q2 (ماه ۴-۶)
- **Rule Engine Migration**
  - انتقال `fieldConditions.ts` به Rule Engine
  - انتقال hardcoded rules در services
  - Rule‌های نمونه CTO (PM delay، criticality)
- **Event Replay** (ADR-022)
  - Event Store Query API
  - Consumer Checkpoint table
  - Replay endpoint
- **Bounded Context** (ADR-019)
  - پوشه‌بندی `domain/maintenance/`، `domain/inventory/`، ...
  - انتقال Aggregate‌ها به context‌های مربوطه
  - Architecture Test برای context boundaries
- **Data Migration** (ADR-021)
  - `infra/form-upcasters.ts`
  - اولین upcaster برای فرم‌های تغییر یافته
- **Schema Multi-Tenant Ready** (ADR-012 revised)
  - `tenant_id` به همه جداول اصلی
  - `app_current_tenant_id()` SQL function
- **Test Coverage**
  - threshold به ۶۵/۵۵/۶۰/۶۵
  - هدف: ۶۵٪

### RC6-Q1 (ماه ۷-۹)
- **Metadata Driven Runtime** (Level 3)
  - Permission Metadata (ADR-024)
  - Dashboard Metadata
- **Rule Engine UI**
  - Rule Designer visual برای admin
  - Rule testing UI
  - Rule audit log
- **Multi-Tenant Activation** (ADR-012)
  - RLS policies با `tenant_id`
  - UI برای switch بین tenant‌ها
- **Tracing** (ADR-023)
  - OpenTelemetry integration
  - Jaeger export
- **Test Coverage**
  - threshold به ۷۰/۶۰/۶۵/۷۰
  - هدف: ۷۰٪ واقعی

### RC6-Q2 (ماه ۱۰-۱۲)
- **نصب در کارخانه اول** (single-tenant)
- **Hardening**
  - Security audit
  - Performance optimization
  - Documentation finalize
- **Training**
  - User guide
  - Admin training
  - Developer onboarding guide

### RC7+ (پس از ۱.۰)
- **Metadata Driven Runtime** (Level 4 — Self-Describing)
- **Navigation Metadata** (ADR-024)
- **Background Data Migration**
- **Multi-Tenant در کارخانه دوم**
- **Mobile App** (اگر نیاز بود)

---

## 🚫 چه چیزهایی در ۱.۰ **نه**

طبق Constitution اصل ۷ (Complexity Budget) و توصیه CTO:

- ❌ **IoT Integration** — پیچیدنده، خارج از اسکوپ
- ❌ **AI/Predictive Maintenance** — پیچیدنده، خارج از اسکوپ
- ❌ **ML-based Rules** — Rule Engine rule-based است
- ❌ **Mobile App** — در RC7+
- ❌ **Real-time IoT dashboards** — در ۲.۰
- ❌ **Custom Reporting UI** — در RC7+
- ❌ **Workflow Visual Designer** — در RC7+ (الان form-based)

---

## 📊 معیارهای آمادگی ۱.۰

### Technical Readiness
| معیار | هدف | وضعیت فعلی |
|---|---|---|
| Test Coverage (real v8) | ۷۰٪ | ~۸۲٪ تخمینی |
| Architecture Test | ۱۰۰٪ PASS | ۱۴/۱۵ PASS + ۱ WARNING |
| Static Fitness | ۱۰۰٪ PASS | ۸/۱۰ PASS + WARNING |
| Runtime Fitness | ۱۰۰٪ PASS | ۸/۱۰ PASS + WARNING |
| ADR Coverage | ۲۰+ ADR | ۱۷ ADR |
| Constitution | ۱۱ اصل | ۱۱ اصل ✅ |

### Functional Readiness
| معیار | هدف | وضعیت |
|---|---|---|
| Rule Engine | Core + ۳ نمونه rule | 📋 Design |
| Metadata Driven | Form + Workflow + Permission | 📋 Form + Workflow فعال |
| Multi-Tenant | Schema Ready | 📋 در RC5 |
| Event Replay | API + Consumer Checkpoint | 📋 Design |
| Health Check | /health، /live، /ready | ✅ پیاده شد |
| API Versioning | v1 با documentation | 📋 Design |

### Documentation Readiness
| معیار | هدف | وضعیت |
|---|---|---|
| Constitution | کامل | ✅ |
| ADR | ۲۰+ | ۱۷ (۳ تا رسیدن) |
| User Guide | کامل | ✅ |
| Admin Guide | کامل | 📋 در RC6 |
| Developer Onboarding | کامل | 📋 در RC6 |
| API Documentation | OpenAPI | 📋 در RC6 |

---

## 🎯 تعریف Done برای ۱.۰

نسخه ۱.۰ زمانی آماده است که:

1. ✅ **Rule Engine** فعال و ۳+ rule واقعی در production
2. ✅ **Metadata Driven** Form + Workflow + Permission
3. ✅ **Multi-Tenant** Schema Ready (Activation در RC6)
4. ✅ **Event Replay** قابل استفاده
5. ✅ **Bounded Context** از هم جدا
6. ✅ **API Versioning** v1 با documentation
7. ✅ **Test Coverage** ۷۰٪ واقعی (v8)
8. ✅ **Architecture Test** ۱۰۰٪ PASS (بدون WARNING)
9. ✅ **Fitness Functions** Static + Runtime
10. ✅ **Health Check** در Kubernetes
11. ✅ **نصب در کارخانه اول** با feedback مثبت
12. ✅ **مستندات** کامل (User + Admin + Developer)

---

## 🏆 ارزیابی CTO (Phase 5)

CTO ارزیابی کرد:
- Architecture: **9.2/10**
- Maintainability: **9.0/10**
- Scalability: **8.8/10**
- Extensibility: **9.5/10**
- Enterprise Readiness: **8.6/10**

هدف ۱.۰:
- Architecture: ۹.۵+
- Maintainability: ۹.۵+
- Scalability: ۹.۰+
- Extensibility: ۹.۵+
- Enterprise Readiness: ۹.۰+

---

## 📝 یادآوری نهایی

CTO گفت:
> «جهت حرکت پروژه را درست می‌بینم. در RC1 و RC2 بیشتر حس می‌کردم قابلیت‌ها روی هم انباشته می‌شوند. اما از RC4 به بعد، معماری دارد خودش توسعه را هدایت می‌کند، نه برعکس. این همان تغییری است که یک پروژه را از یک نرم‌افزار کاربردی به یک پلتفرم صنعتی قابل‌توسعه تبدیل می‌کند.»

این نقشه راه، مسیر تبدیل NewRay از **نرم‌افزار** به **پلتفرم** را تعریف می‌کند.

---

**نسخه:** 1.0
**تاریخ:** RC4 Phase 5
**تأیید کننده:** CTO + Architecture Team
