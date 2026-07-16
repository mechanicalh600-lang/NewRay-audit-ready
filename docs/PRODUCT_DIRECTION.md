# Product Direction — تصمیم مسیر رای‌نو

> **CTO پرسید:**
> «NewRay دقیقاً می‌خواهد چه چیزی باشد؟ سه انتخاب دارید:
> ۱. CMMS
> ۲. EAM Platform
> ۳. Industrial Application Platform
>
> به نظر من، شما کم‌کم دارید به گزینه سوم نزدیک می‌شوید. ولی اگر واقعاً این هدف است، باید از همین امروز تصمیم‌های معماری را بر اساس Platform بگیرید، نه CMMS.»

این سند یک **تصمیم محصول** است، نه ADR. چون فراتر از معماری است.

---

## تحلیل سه گزینه

### گزینه ۱: CMMS (Computerized Maintenance Management System)

**تعریف:** نرم‌افزار مدیریت نگهداری و تعمیرات.

**ویژگی‌ها:**
- Work Order management
- PM scheduling
- Asset tracking
- Spare parts inventory
- گزارش‌های نگهداری

**محدودیت:**
- فقط Maintenance
- منطق تجاری hardcoded
- Customization محدود

**مثال:** Fiix، UpKeep، Hippo CMMS

---

### گزینه ۲: EAM (Enterprise Asset Management) Platform

**تعریف:** مدیریت دارایی‌های سازمان در طول چرخه حیات.

**ویژگی‌ها:**
- همه قابلیت‌های CMMS
- + Procurement
- + Lifecycle management
- + Financial tracking (depreciation)
- + Compliance management

**محدودیت:**
- گستره وسیع‌تر ولی هنوز محدود به Asset
- منطق هنوز hardcoded

**مثال:** IBM Maximo، SAP PM، Infor EAM

---

### گزینه ۳: Industrial Application Platform

**تعریف:** سکوی توسعه برای نرم‌افزارهای صنعتی.

**ویژگی‌ها:**
- همه قابلیت‌های EAM
- + موتور Metadata Driven (Form/Workflow/Report از Metadata)
- + Rule Engine (قوانین تجاری توسط مدیر)
- + Bounded Context (قابل توسعه مستقل)
- + Multi-Tenant (هر کارخانه Metadata خودش)
- + API Platform (برای integration)
- + Custom modules بدون کدنویسی

**تفاوت کلیدی:** مشتری نمی‌خرد «نرم‌افزار نگهداری»، می‌خرد «سکوی توسعه صنعتی».

**مثال:** Salesforce (برای CRM)، SAP Business ByDesign (برای ERP)

---

## تصمیم رای‌نو

### **گزینه ۳: Industrial Application Platform**

ولی با یک **شرط مهم**:

> **در ۱.۰، رای‌نو یک CMMS قدرتمند است که زیرساخت پلتفرم را دارد.**
>
> یعنی:
> - **ظاهر:** CMMS (کاربر CMMS می‌بیند)
> - **باطن:** Platform (معماری پلتفرم است)
> - **آینده:** تبدیل به Platform کامل (در ۲.۰+)

### چرا این رویکرد؟

1. **مشتری اول CMMS می‌خواهد** — نمی‌داند Platform چیست.
2. **ولی ما زیرساخت پلتفرم را می‌سازیم** — تا وقتی مشتری خواست customize کند، ممکن باشد.
3. **در ۲.۰+** وقتی چند کارخانه داشتیم، Platform واقعی می‌شود.

---

## تأثیر بر تصمیم‌های معماری

این تصمیم، معماری را هدایت می‌کند:

### ۱. Metadata Driven (نه Hardcoded)
- همه Form/Workflow/Report از Metadata.
- مشتری می‌تواند بدون developer تغییر دهد.
- **وضعیت:** Level 2 (الان) → Level 3 (RC6)

### ۲. Multi-Tenant از روز اول (Schema Ready)
- هر کارخانه tenant خودش.
- هر tenant Metadata خودش.
- **وضعیت:** Schema Ready در RC5، Activation در RC6

### ۳. Bounded Context
- ماژول‌های مستقل (Maintenance، Inventory، ...).
- هر مشتری می‌تواند ماژول‌های مختلفی بخرد.
- **وضعیت:** Design در ADR-019

### ۴. Rule Engine
- قوانین تجاری توسط مدیر، نه developer.
- هر کارخانه قوانین خودش.
- **وضعیت:** Design در ADR-018

### ۵. API Platform
- API‌ها versioned و documented.
- مشتری می‌تواند integration بسازد.
- **وضعیت:** Design در ADR-020

### ۶. Plugin Architecture (آینده)
- مشتری می‌تواند ماژول اختصاصی بسازد.
- در ۲.۰+.

---

## چه چیزهایی **نه** (در ۱.۰)

چون هدف Platform است، ولی در ۱.₀ CMMS ارائه می‌دهیم:

| قابلیت | ۱.۰ | ۲.۰+ |
|---|---|---|
| CMMS کامل | ✅ | ✅ |
| Metadata Driven Forms | ✅ | ✅ |
| Rule Engine (declarative) | ✅ | ✅ |
| Multi-Tenant | Schema Ready | Activation |
| Bounded Context | ✅ (internal) | ✅ (visible) |
| Plugin SDK | ❌ | ✅ |
| Marketplace | ❌ | ✅ |
| Custom Module Builder | ❌ | ✅ |
| AI/Predictive | ❌ | ✅ (۲.۰+) |
| IoT | ❌ | ✅ (۲.۰+) |
| Mobile | ❌ | ✅ (RC7+) |

---

## تأثیر بر Product Management

### Pricing Model (آینده)
- **۱.۰:** Per-user CMMS license
- **۲.۰:** Platform license + per-module
- **۳.۰:** Marketplace revenue

### Target Customer
- **۱.۰:** کارخانه‌های متوسط که CMMS می‌خواهند
- **۲.۰:** کارخانه‌های بزرگ که customization می‌خواهند
- **۳.۰:** System Integrator‌ها که برای مشتریانشان راه‌حل می‌سازند

---

## تأثیر بر Documentation

### User Documentation
- **۱.₀:** «چگونه از CMMS استفاده کنید»
- **۲.₀+:** «چگونه پلتفرم را customize کنید»

### Developer Documentation
- **۱.₀:** Internal architecture (ADR، Constitution)
- **۲.₀+:** Plugin SDK docs، API reference

---

## جمع‌بندی

CTO درست دید: ما به سمت Platform حرکت می‌کنیم. ولی:

1. **در ۱.۰** یک CMMS قدرتمند ارائه می‌دهیم — چون مشتری اول CMMS می‌خواهد.
2. **زیرساخت پلتفرم** را از الان می‌سازیم — Metadata، Rule Engine، Bounded Context، Multi-Tenant.
3. **در ۲.₀+** وقتی چند کارخانه داشتیم، Platform واقعی می‌شود.

این رویکرد **«Trojan Horse»** است: CMMS را به مشتری می‌دهیم، ولی داخلش پلتفرم است. وقتی مشتری خواست بیشتر، زیرساخت آماده است.

---

## References

- Constitution (کلیه اصول — پلتفرم نیازمند همه اصول)
- ADR-024 (Metadata Driven Runtime — قلب پلتفرم)
- ADR-018 (Rule Engine — قابلیت شخصی‌سازی)
- ADR-019 (Bounded Context — ماژولار بودن)
- ADR-012 (Multi-Tenant — هر کارخانه جدا)
- ROADMAP_TO_1.0.md

---

**تصمیم نهایی:** Industrial Application Platform، با عرضه CMMS در ۱.₀.

**تاریخ:** RC4 Phase 6
**تأیید:** CTO + Product Team
