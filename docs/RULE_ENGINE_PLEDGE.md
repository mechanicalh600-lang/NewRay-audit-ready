# Rule Engine Pledge — قول حفظ declarative بودن

> **CTO هشدار داد:**
> «لطفاً Rule Engine را به زبان برنامه‌نویسی تبدیل نکنید. من در پروژه‌های زیادی دیده‌ام که Rule Engine کم‌کم تبدیل به یک زبان اسکریپتی شده که فقط سازنده‌اش آن را می‌فهمد. قانون من: Rule باید توسط مدیر نگهداری قابل فهم باشد. نه فقط توسط برنامه‌نویس. اگر Maintenance Manager نتواند Rule را بخواند، شکست خورده‌اید.»

این سند یک **تعهد** است، نه یک ADR. چون یک تصمیم برگشت‌ناپذیر نیست — یک **اصل مداوم** است.

---

## تعهد

**Rule Engine رای‌نو همیشه declarative خواهد بود.**

هر Rule باید توسط یک **Maintenance Manager** (نه برنامه‌نویس) قابل فهم باشد.

---

## معیار خوانایی Rule

### تست «مدیر نگهداری»:
هر Rule قبل از publish باید به یک مدیر نگهداری نشان داده شود. اگر نتوانست در **۳۰ ثانیه** بفهمد Rule چه می‌کند، Rule باید ساده شود.

### نمونه قابل فهم (✅):

```
وقتی:
  - تجهیز بحرانی است (Criticality = HIGH)
  - و تأخیر PM بیشتر از ۵ روز است

آن‌گاه:
  - دستور کار بساز
  - مدیر نگهداری را مطلع کن
  - بعد از ۲ ساعت به مدیر کارخانه اطلاع بده
```

### نمونه غیرقابل فهم (❌ ممنوع):

```javascript
// ❌ این یک زبان اسکریپتی است، نه Rule
function evaluate(ctx) {
  const result = [];
  if (ctx.asset.criticality === 'HIGH') {
    if (ctx.pm.delay > 5) {
      result.push({ type: 'create_wo', priority: 'CRITICAL' });
      const mgr = await getManager(ctx.asset.dept);
      if (mgr) {
        result.push({ type: 'notify', user: mgr.id });
        setTimeout(() => {
          if (!ctx.wo.assigned) {
            result.push({ type: 'escalate', to: 'plant_manager' });
          }
        }, 2 * 60 * 60 * 1000);
      }
    }
  }
  return result;
}
```

---

## قوانین حفظ declarative بودن

### ۱. هیچ تابع قابل اجرا در Rule نیست
- Rule فقط **شرط** و **action** دارد.
- No functions، no loops، no variables.
- Expression Engine فقط ارزیابی می‌کند، نه اجرا.

### ۲. Action‌ها محدود و نام‌دار هستند
| Action مجاز | توضیح |
|---|---|
| `create_work_order` | ساخت WO |
| `notify` | اطلاع‌رسانی |
| `escalate` | ارجاع به سطح بالاتر |
| `set_field` | تنظیم فیلد |
| `transition` | تغییر وضعیت |
| `webhook` | فراخوانی webhook |

هر action جدید نیاز به ADR دارد.

### ۳. Condition فقط Expression است
```typescript
// ✅ صحیح — Expression
condition: {
  type: 'binary',
  operator: 'AND',
  left: { type: 'field', fieldName: 'asset.criticality', op: '==', value: 'HIGH' },
  right: { type: 'field', fieldName: 'pm.delayDays', op: '>', value: 5 }
}

// ❌ ممنوع — کد
condition: (ctx) => {
  // ...
}
```

### ۴. هیچ side effect در evaluation نیست
- ارزیابی condition نباید چیزی تغییر دهد.
- side effect فقط در Action (که از طریق Event Bus اجرا می‌شود).

### ۵. Rule Designer UI باید visual باشد
- در RC6، Rule Designer visual ساخته شود.
- مدیر بتواند drag-and-drop کند.
- نه کدنویسی.

---

## Audit هفتگی

هر هفته، یک Rule را به‌صورت تصادفی انتخاب کن و بپرس:
1. «آیا این Rule در ۳۰ ثانیه قابل فهم است؟»
2. «آیا مدیر نگهداری می‌تواند آن را تغییر دهد؟»
3. «آیا تبدیل به زبان اسکریپتی شده؟»

اگر پاسخ به سؤال ۳ «بله» است: **فوری ساده‌سازی**.

---

## خط قرمزها

این موارد **هرگز** به Rule Engine اضافه نمی‌شوند:

- ❌ Variables و assignment
- ❌ Loops (for، while)
- ❌ Functions تعریف‌شده توسط کاربر
- ❓ Conditional expressions پیچیده (مثل nested ternary)
- ❌ Side effects در evaluation
- ❌ Direct DB access از Rule
- ❓ Direct API calls از Rule

اگر روزی نیاز به این‌ها شد، یعنی Rule Engine جای اشتباهی استفاده شده — آن logic باید در Domain Service باشد.

---

## References

- ADR-018 (Rule Engine Design)
- Constitution اصل ۴ (Business Ruleها در Domain)
- Constitution اصل ۱۱ (استقلال از ابزار — Rule Engine نباید به idiom خاص وابسته باشد)
- Drools DRL (الهام بخش — ولی ساده‌تر)
- Easy Rules (Java — الگوی declarative)
