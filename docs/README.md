# 📚 مستندات رای‌نو — سلسله‌مراتب

> **هر توسعه‌دهنده جدید، قبل از اولین Commit، باید این سلسله‌مراتب را بخواند.**

## 📜 سلسله‌مراتب مستندات (از بالا به پایین)

```
┌─────────────────────────────────────────────────────────┐
│  ۱. CONSTITUTION  (بالاترین مرجع — غیرقابل مذاکره)       │
│     docs/NEWRAY_CONSTITUTION.md (۱۱ اصل + ۳ Amendment)  │
├─────────────────────────────────────────────────────────┤
│  ۲. ADR  (تصمیمات معماری — تابع Constitution)            │
│     docs/adr/ADR-001 ... ADR-025                        │
├─────────────────────────────────────────────────────────┤
│  ۳. ANTI_PATTERNS  (چیزهای ممنوع)                        │
│     docs/ANTI_PATTERNS.md                               │
├─────────────────────────────────────────────────────────┤
│  ۴. PRODUCT DIRECTION  (تصمیم محصول)                     │
│     docs/PRODUCT_DIRECTION.md                           │
├─────────────────────────────────────────────────────────┤
│  ۵. PLEDGES  (تعهدات)                                    │
│     docs/RULE_ENGINE_PLEDGE.md                          │
├─────────────────────────────────────────────────────────┤
│  ۶. Fitness Functions  (اندازه‌گیری سلامت معماری)         │
│     scripts/architecture-test.mjs                       │
│     scripts/fitness-functions.mjs                       │
│     scripts/runtime-fitness.mjs                         │
├─────────────────────────────────────────────────────────┤
│  ۷. Architecture Manifesto  (مانیفست فنی)                │
│     docs/ARCHITECTURE_MANIFESTO_V2.md                   │
├─────────────────────────────────────────────────────────┤
│  ۸. راهنماها  (QUICKSTART، USER_GUIDE، ...)              │
│     docs/QUICKSTART.md، docs/USER_GUIDE.md، ...         │
├─────────────────────────────────────────────────────────┤
│  ۹. گزارش‌ها و تحلیل‌ها  (RC1، RC4، AUDIT، ...)           │
│     docs/RC4_FINAL_REPORT.md، docs/CALIBRATION_TEST.md, │
│     docs/OVERENGINEERING_CHECK.md، docs/ROADMAP_TO_1.0  │
└─────────────────────────────────────────────────────────┘
```

## 🎯 ترتیب خواندن برای توسعه‌دهنده جدید

### روز اول:
1. **[Constitution](./NEWRAY_CONSTITUTION.md)** — ۱۰ اصل غیرقابل مذاکره (۲۰ دقیقه)
2. **[ADR-003: DDD](./adr/ADR-003-domain-driven-design.md)** — چرا DDD
3. **[ADR-011: Aggregate Boundary](./adr/ADR-011-aggregate-boundary.md)** — چگونه aggregate‌ها با هم صحبت می‌کنند
4. **[QUICKSTART](./QUICKSTART.md)** — راه‌اندازی محلی

### روز دوم:
5. **[ADR-001 تا ADR-014](./adr/README.md)** — همه ADRها به ترتیب
6. **[Architecture Manifesto V2](./ARCHITECTURE_MANIFESTO_V2.md)** — ۱۰ موتور پلتفرم
7. **[ERD](./ERD.md)** — نمودار ارتباط موجودیت‌ها

### قبل از اولین Commit:
8. **[Architecture Test](../scripts/architecture-test.mjs)** را اجرا کن — باید PASS باشد
9. **[Fitness Functions](../scripts/fitness-functions.mjs)** را اجرا کن — باید در آستانه باشد
10. اگر قابلیت جدیدی اضافه می‌کنی: **ADR بنویس** (اصل ۱ Constitution)

## ⚖️ قانون تقدم

اگر تعارضی بین سطوح وجود داشت:

| تعارض | برنده |
|---|---|
| Constitution vs ADR | **Constitution** |
| ADR vs Manifesto | **ADR** |
| Manifesto vs راهنما | **Manifesto** |
| هر کدام vs کد | **سند** (کد باید اصلاح شود) |

تنها استثنا: اگر کد نقض Constitution کرد ولی ADR جدیدی آن را توجیه کند، ADR جدید **Constitution Amendment** محسوب می‌شود و باید در فایل Constitution ثبت شود.

## 🔄 فرآیند تغییر

### تغییر Constitution:
1. Amendment proposal در Architecture Review
2. تأیید CTO + Lead Developer
3. ثبت در فایل Constitution با شماره Amendment

### افزودن ADR:
1. ADR با `Status: Proposed`
2. Architecture Review
3. اگر پذیرفته شد: `Status: Accepted`
4. اگر ADR قبلی را نقض کرد: قبلی `Status: Superseded`

### تغییر Fitness Functions:
1. اضافه کردن آستانه جدید به `scripts/fitness-functions.mjs`
2. اجرا روی کد فعلی — باید PASS باشد (یا WARNING صادقانه)
3. ثبت در ADR

## 📊 وضعیت فعلی

| سطح | تعداد | آخرین به‌روزرسانی |
|---|---|---|
| Constitution | ۱ سند با ۱۰ اصل | RC4 |
| ADR | ۱۴ رکورد | RC4 |
| Fitness Functions | ۱۰ تابع | RC4 |
| Manifesto | V2 (۱۰ موتور) | RC3 |
| راهنماها | ۱۵+ سند | RC4 |
| گزارش‌ها | ۸+ سند | RC4 |

---

**نکته نهایی:** اگر در هر سطح شکست کردید، به سطح بالاتر رجوع کنید. Constitution همیشه حرف آخر را می‌زند.
