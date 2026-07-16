# گزارش فاز ۰ — مرور کامل سیستم

> ۵ ممیز تخصصی به‌صورت موازی کل سیستم را بررسی کردند.
> این گزارش خلاصه یافته‌ها و نقشه راه اجرایی است.

---

## 📊 آمار کلیدی

| حوزه | تعداد مشکل | بحرانی (P0) | مهم (P1) | متوسط (P2) |
|------|-----------|-------------|----------|------------|
| صفحات (alert, شبیه‌سازی, دکمه‌های مرده) | ۲۲۹ | ۵ | ۹+ | — |
| منو و ارتباط صفحات | ۵ | ۲ | ۲ | ۱ |
| موتور داینامیک | ۱۲ | ۵ | ۵ | ۲ |
| دیتابیس (versioning, snapshot) | ۱۸ | ۷ | ۶ | ۶ |
| UI/UX و دسترس‌پذیری | ۴۳ | ۱۹ | ۱۴ | ۱۰ |
| **کل** | **۳۰۷** | **۳۸** | **۳۶** | **۱۹** |

---

## 🔴 ۳۸ مشکل بحرانی (P0) — خلاصه

### الف) صفحات و عملکرد (۵ مورد)
1. **۲۱۱ `alert()`** به‌جای toast — ریشه: `utils/feedback.ts` فقط ۸ خط است
2. **دکمه ویرایش PM** — `alert('ویرایش (پیاده‌سازی نشده)')`
3. **دکمه PDF در WorkOrderList** — فقط alert
4. **دکمه حذف PermitToWork** — فقط state محلی پاک می‌کند، DB باقی می‌ماند
5. **ورودی صوتی** در ControlRoomReport و ShiftHandover — فقط alert

### ب) منو و navigation (۲ مورد)
6. **حلقه back در `/admin/*`** — back به `/admin` می‌رود که ریدایرکت می‌شود
7. **۱۳ مسیر processForm** دکمه بازگشت گوش نمی‌دهند → داده فرم از دست می‌رود

### ج) موتور داینامیک (۵ مورد)
8. **نبود Schema Snapshotting** — تغییر schema ادمین، داده‌های قدیمی را می‌شکند
9. **Versioning overwrite است نه append** — history از دست می‌رود
10. **Validation به dangling references چک نمی‌کند**
11. **ReportTemplateDesign دکمه Print ندارد**
12. **entityFormRuntime migration خودکار DDL ندارد**

### د) دیتابیس (۷ مورد)
13. **Versioning اسمی، نه واقعی** — در ۴ از ۶ جدول
14. **Snapshot غایب** — هیچ `schema_snapshot` ذخیره نمی‌شود
15. **Draft/Publish فقط counter** — جداگانه ذخیره نمی‌شود
16. **payload_version بدون link** — فقط int است، نه FK
17. **cartable_items.workflow_id text بدون FK**
18. **عدم یکنواختی ext_* در entity tables**
19. **نبود GIN index روی custom_fields**

### هـ) UI/UX (۱۹ مورد — مهم‌ترین‌ها)
20. **auto-logout بدون warning** → data loss
21. **`feedback.ts` فقط ۸ خط با alert**
22. **۱۵+ alert در `validateDynamicForm.ts`**
23. **مودال‌ها ESC و click-outside ندارند**
24. **مودال‌ها focus trap ندارند**
25. **SmartTable error state با retry ندارد**
26. **۶ دکمه آیکن‌محور در Layout بدون aria-label**
27. **div پروفایل با onClick به‌جای `<button>`**
28. **SplashScreen متناقض** (۵۰۰ms vs ۶۰۰۰ms)

---

## 🏗️ نقشه راه اجرایی (به‌روزرسانی‌شده)

بر اساس یافته‌ها، ترتیب فازها را بهینه کردم:

### فاز ۱A: زیرساخت UI (۲-۳ روز) ⭐ پیش‌نیاز همه چیز
**هدف**: toast، مودال، validation — پایه همه صفحات

1. **سیستم Toast** (react-hot-toast یا custom)
   - جایگزینی `utils/feedback.ts`
   - جایگزینی ۲۱۱ `alert()`
   - جایگزینی ۱۵+ alert در `validateDynamicForm.ts`

2. **مودال یکپارچه** (Modal primitive)
   - focus trap
   - ESC handler
   - click-outside
   - ARIA

3. **auto-logout warning**
   - modal ۶۰ ثانیه قبل
   - «ادامه نشست» button

### فاز ۱B: موتور داینامیک — دیتابیس (۲-۳ روز) ⭐ هسته اصلی
**هدف**: versioning و snapshot واقعی

1. **جدول `report_definition_versions`** — versioning append
2. **جدول `process_form_versions`** — versioning append
3. **`schema_snapshot` در `report_records`** — ذخیره schema در زمان ثبت
4. **`schema_snapshot` در `cartable_items`**
5. **اصلاح `cartable_items.workflow_id` به uuid + FK**
6. **UNIQUE روی نسخه‌ها** در workflow_definitions و report_templates

### فاز ۱C: موتور داینامیک — کد (۳-۴ روز) ⭐ هسته اصلی
**هدف**: قابلیت‌های گمشده

1. **Computed Fields** — `computed: { expression, dependsOn }`
2. **Conditional Required** — `requiredIf: { field, op, value }`
3. **File Upload** — type `file` با storage
4. **Repeatable Sections** — type `repeatable_section` با sub-schema
5. **Schema Snapshotting در save** — ذخیره snapshot در زمان ثبت
6. **Validation dangling references** — چک tabId/groupId/sectionId

### فاز ۲: بازطراحی Designer‌ها (۵-۷ روز)
1. **ReportFormDesign** — drag-and-drop، preview زنده، publish/draft
2. **ProcessFormDesign** — همان الگو
3. **WorkflowDesigner** — بهبود canvas
4. **ReportTemplateDesign** — دکمه Print، بهبود WYSIWYG

### فاز ۳: ماژول‌های CMMS (۸-۱۰ روز)
1. Cost Tracking
2. KPI‌های واقعی
3. PM Automation
4. Notifications

### فاز ۴: بهبود UI/UX (۵-۷ روز)
1. skeleton loader
2. empty states
3. aria-label‌ها
4. focus trap
5. breadcrumb
6. keyboard navigation

### فاز ۵: امنیت و کارایی (۳-۵ روز)
1. password policy
2. account lockout
3. pagination واقعی
4. virtualization
5. AppContext split

---

## 🎯 پیشنهاد شروع

**از فاز ۱A شروع کنیم** — زیرساخت UI. این به ما یک پایه می‌دهد:
- toast به‌جای ۲۱۱ alert
- مودال یکپارچه با ESC و focus trap
- auto-logout warning

سپس **فاز ۱B و ۱C** (موتور داینامیک) را انجام می‌دهیم.

### برآورد زمان
| فاز | زمان |
|------|------|
| ۱A: زیرساخت UI | ۲-۳ روز |
| ۱B: موتور داینامیک — دیتابیس | ۲-۳ روز |
| ۱C: موتور داینامیک — کد | ۳-۴ روز |
| ۲: Designer‌ها | ۵-۷ روز |
| ۳: CMMS | ۸-۱۰ روز |
| ۴: UI/UX | ۵-۷ روز |
| ۵: امنیت و کارایی | ۳-۵ روز |
| **کل** | **۲۸-۳۹ روز** |

---

## 📋 جزئیات کامل

گزارش‌های تفصیلی هر ممیز در `worklog.md` (خطوط ۳۳۸۵+) موجود است.
