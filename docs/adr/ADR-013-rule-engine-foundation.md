# ADR-013: Rule Engine as Foundation

**Status:** Accepted
**Date:** RC4

## Context

CTO محترم گفت:
> «Rule Engine مهم‌ترین بخش باقی‌مانده است. نه IoT، نه AI، نه Predictive، نه Mobile — فقط Rule Engine. چرا؟ چون وقتی Rule Engine داشته باشی، همه چیزهای دیگر از آن استفاده می‌کنند.»

این درست است. Rule Engine یک **پایه (Foundation)** است، نه یک feature.

## Decision

**Rule Engine در RC5-Q1 به‌عنوان اولویت اول ساخته می‌شود.**

### تفاوت Rule Engine با Rule‌های موجود

در حال حاضر، rule‌ها در سه جا پخش‌اند:
1. **State Machine Guards** (مثلاً `laborHours > 0` برای complete)
2. **Form Validation** (مثلاً `requiredIf` در `utils/fieldConditions.ts`)
3. **Hardcoded logic در services** (مثلاً `if (user.role !== 'ADMIN')`)

این **سه موتور rule مجزا**، فرسایش ایجاد می‌کنند. Rule Engine یکپارچه، همه را جایگزین می‌کند.

## Design

### ۱. Rule Definition (در Metadata Kernel)

```typescript
interface RuleDefinition {
  id: string;
  name: string;
  // شرط (expression)
  condition: Expression;
  // action
  action: RuleAction;
  // first match wins
  priority: number;
  // چه زمانی فعال است؟
  scope: RuleScope;
  // کدام aggregate؟
  target: 'work_order' | 'asset' | 'pm_plan' | 'global';
}

interface RuleAction {
  type: 'set_field' | 'block' | 'notify' | 'transition' | 'calculate';
  target?: string;
  value?: Expression;
}
```

### ۲. Expression Engine

استفاده از `safeEvalExpression` موجود در `services/reportTemplates.ts` — ولی جداگانه به‌عنوان `lib/expression-engine/`.

### ۳. Rule Registry (در Metadata Kernel)

هر rule در Metadata Kernel ثبت می‌شود با:
- `component: 'rule'`
- `version: SemVer`
- `dependencies: [{ component: 'form', key: '...', minVersion: '...' }]`

این یعنی rule‌ها هم Versioning و Compatibility Matrix دارند.

### ۴. Rule Evaluator

```typescript
class RuleEvaluator {
  constructor(private kernel: MetadataKernel) {}

  evaluate(target: string, context: Record<string, unknown>): RuleEvalResult[] {
    const rules = this.kernel.registry.discover({
      component: 'rule',
      lifecycle: 'PUBLISHED',
      metadataMatch: { target },
    });

    return rules
      .sort((a, b) => (a.priority || 0) - (b.priority || 0))
      .map((rule) => this.evaluateRule(rule, context))
      .filter((r) => r.matched);
  }
}
```

## Use Cases در CMMS

| سناریو | Rule |
|---|---|
| اگر `priority = CRITICAL` و `assignee = null`، block | Rule for WorkOrder assign |
| اگر `laborHours > 8`، notify supervisor | Rule for WorkOrder complete |
| اگر `asset.category = 'پمپ'` و `failure_count > 3`، auto-create PM | Rule for Asset monitoring |
| اگر `inventory.qty < reorder_point`، auto-create purchase request | Rule for Inventory |
| اگر `work_order.status = IN_PROGRESS` و `days_open > 7`، escalate | Rule for SLA |

## Integration Points

| موتور | نحوه استفاده |
|---|---|
| State Machine | Guard‌ها می‌توانند به Rule Engine delegate کنند |
| Form Validation | `requiredIf` و `showIf` به Rule Engine منتقل شوند |
| Workflow Engine | Conditional routing با Rule Engine |
| Notification Engine | Trigger conditions با Rule Engine |
| PM Automation | Generation triggers با Rule Engine |

## Non-Goals (این کارها نمی‌کنیم)

- **ML-based rules:** خیر. Rule Engine rule-based است، نه ML.
- **Rule UI برای end-user:** در RC5 نه. اول API، بعد UI.
- **Distributed rule execution:** خیر. single-process.

## Migration Path

### مرحله ۱ (RC5-Q1): Core
- `lib/rule-engine/` با Expression Engine، Rule Registry، Evaluator
- Integration با WorkOrder aggregate (به‌عنوان State Machine guards)

### مرحله ۲ (RC5-Q2): Migration
- انتقال `fieldConditions.ts` به Rule Engine
- انتقال hardcoded rules در services

### مرحله ۳ (RC6): UI
- Rule Designer برای admin
- Rule testing UI

## Consequences

### مثبت:
- یک موتور rule به‌جای سه موتور مجزا.
- rule‌ها versioning و compatibility دارند.
- مدیر می‌تواند rule‌ها را بدون developer تغییر دهد.

### منفی:
- پیچیدتی اولیه (Rule Engine خودش یک subsystem است).
- مهاجرت rule‌های موجود نیاز به زمان دارد.

## Risk

**بزرگ‌ترین ریسک:** Rule Engine به یک "god engine" تبدیل شود (همه چیز را بخواهد انجام دهد).

**Mitigation:** Constitution اصل ۷ (Complexity Budget). Rule Engine فقط rule‌های declarative ارزیابی می‌کند — side effect‌ها (notify، transition) باید از طریق Event Bus باشند.

## References

- Constitution اصل ۵ (Metadata منبع حقیقت)
- Constitution اصل ۷ (Complexity Budget)
- Drools (Java Rule Engine) — الهام بخش
- Martin Fowler: "Should I use a Rules Engine?"
