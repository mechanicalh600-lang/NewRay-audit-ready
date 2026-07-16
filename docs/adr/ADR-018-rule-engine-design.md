# ADR-018: Rule Engine Design — قلب پلتفرم رای‌نو

**Status:** Accepted (Design — پیاده‌سازی در RC5)
**Date:** RC4 Phase 5

## Context

CTO محترم چندین بار تأکید کرد:
> «Rule Engine مهم‌ترین بخش باقی‌مانده است. نه IoT، نه AI، نه Predictive، نه Mobile — فقط Rule Engine. چون وقتی Rule Engine داشته باشی، همه چیزهای دیگر از آن استفاده می‌کنند.»
>
> «هدف Rule Engine باید این باشد که مدیر نگهداری بتواند بدون تغییر کد قوانین کارخانه را تعریف کند.»

نمونه CTO:
```
IF Asset.Criticality == HIGH
AND PM.Delay > 5 Days
THEN
  Create Work Order
  Notify Maintenance Manager
  Escalate After 2 Hours
```

اگر این موتور خوب ساخته شود، NewRay از CMMS به **Platform** تبدیل می‌شود.

## Decision

ساخت `lib/rule-engine/` با چهار جزء:

1. **Rule Definition** (Metadata Kernel)
2. **Expression Engine** (evaluator امن)
3. **Rule Evaluator** (اجرای rule‌ها)
4. **Action Executor** (اجرای side effects از طریق Event Bus)

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Rule Designer UI (admin)                                    │
│    - Visual rule builder                                     │
│    - Test rule against sample data                           │
│    - Publish rule (versioned)                                │
└─────────────────────┬───────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────────────────┐
│  Metadata Kernel (register, version, lifecycle)              │
│    - Rule definitions stored as MetadataDefinition           │
│    - component: 'rule'                                        │
│    - Versioned (SemVer)                                       │
│    - Dependencies (rule depends on form/workflow)             │
└─────────────────────┬───────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────────────────┐
│  Rule Evaluator                                              │
│    - Input: target (aggregate) + context (data)              │
│    - Fetches active rules from Kernel                        │
│    - Evaluates conditions (Expression Engine)                │
│    - Returns matched rules + actions                         │
└─────────────────────┬───────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────────────────┐
│  Action Executor                                             │
│    - Receives actions from Evaluator                         │
│    - Publishes Domain Events (NOT direct calls)              │
│    - Examples:                                               │
│      - 'create_work_order' → CreateWorkOrder event           │
│      - 'notify' → NotificationRequested event                │
│      - 'escalate' → EscalationRequested event                │
└─────────────────────────────────────────────────────────────┘
```

## Rule Definition Schema

```typescript
interface RuleDefinition {
  id: string;
  name: string;
  description: string;
  
  // چه زمانی فعال است؟
  target: 'work_order' | 'asset' | 'pm_plan' | 'inventory' | 'global';
  trigger: 'on_create' | 'on_update' | 'on_transition' | 'scheduled' | 'manual';
  
  // شرط (Expression)
  condition: Expression;
  
  // action‌ها (به ترتیب اجرا)
  actions: RuleAction[];
  
  // اولویت (اولین match برنده)
  priority: number;
  
  // فعال/غیرفعال
  enabled: boolean;
  
  // تاریخ انقضا (اختیاری)
  expiresAt?: string;
}

interface Expression {
  type: 'binary' | 'unary' | 'literal' | 'field' | 'function';
  operator?: 'AND' | 'OR' | 'NOT' | '==' | '!=' | '>' | '<' | '>=' | '<=' | 'IN' | 'CONTAINS';
  left?: Expression;
  right?: Expression;
  value?: unknown;
  fieldName?: string;
  functionName?: string;
  args?: Expression[];
}

interface RuleAction {
  type: 'create_work_order' | 'notify' | 'escalate' | 'set_field' | 'transition' | 'webhook';
  payload: Record<string, unknown>;
  // تاخیر (مثلاً escalate بعد از ۲ ساعت)
  delayMs?: number;
}
```

## نمونه CTO به‌صورت Rule Definition

```typescript
{
  id: 'rule_critical_pm_delay',
  name: 'PM بحرانی با تأخیر > ۵ روز',
  target: 'pm_plan',
  trigger: 'scheduled', // هر روز بررسی
  condition: {
    type: 'binary',
    operator: 'AND',
    left: {
      type: 'binary',
      operator: '==',
      left: { type: 'field', fieldName: 'asset.criticality' },
      right: { type: 'literal', value: 'HIGH' }
    },
    right: {
      type: 'binary',
      operator: '>',
      left: { type: 'field', fieldName: 'pm.delayDays' },
      right: { type: 'literal', value: 5 }
    }
  },
  actions: [
    {
      type: 'create_work_order',
      payload: { priority: 'CRITICAL', type: 'PM_OVERDUE' }
    },
    {
      type: 'notify',
      payload: { role: 'MAINTENANCE_MANAGER', channel: 'email' }
    },
    {
      type: 'escalate',
      payload: { to: 'PLANT_MANAGER' },
      delayMs: 2 * 60 * 60 * 1000 // ۲ ساعت
    }
  ],
  priority: 100,
  enabled: true
}
```

## Expression Engine

استفاده از `safeEvalExpression` موجود در `services/reportTemplates.ts` — ولی extract شده به `lib/expression-engine/`.

ویژگی‌ها:
- **Без eval/new Function** — recursive-descent parser
- پشتیبانی از: arithmetic، comparison، logical، function calls
- Field access با dot notation (`asset.criticality`)
- Type-safe (هر expression یک type برمی‌گرداند)

## Integration Points

| موتور | نحوه استفاده |
|---|---|
| **State Machine** | Guard‌ها می‌توانند به Rule Engine delegate کنند |
| **Form Validation** | `requiredIf` و `showIf` به Rule Engine منتقل شوند |
| **Workflow Engine** | Conditional routing با Rule Engine |
| **Notification Engine** | Trigger conditions با Rule Engine |
| **PM Automation** | Generation triggers با Rule Engine (نمونه CTO) |

## Migration Strategy

### مرحله ۱ (RC5-Q1): Core
- `lib/rule-engine/` با Expression Engine، Rule Registry، Evaluator، Action Executor
- Integration با WorkOrder aggregate (به‌عنوان State Machine guards)
- API برای CRUD rule‌ها (admin only)

### مرحله ۲ (RC5-Q2): Migration
- انتقال `fieldConditions.ts` به Rule Engine
- انتقال hardcoded rules در services به Rule Engine
- Rule‌های نمونه CTO (PM delay، criticality)

### مرحله ۳ (RC6): UI
- Rule Designer visual برای admin
- Rule testing UI (test against sample data)
- Rule audit log (کدام rule کِی اجرا شد)

## Consequences

### مثبت:
- مدیر کارخانه می‌تواند قوانین را بدون developer تغییر دهد.
- یک موتور rule به‌جای سه موتور مجزا.
- rule‌ها versioning و compatibility دارند.
- همه موتورها (State Machine، Workflow، Notification) از یک منبع تغذیه می‌کنند.

### منفی:
- پیچیدگی اولیه (Rule Engine خودش یک subsystem است).
- مهاجرت rule‌های موجود نیاز به زمان دارد.
- ریسک: Rule Engine به "god engine" تبدیل شود.

### Mitigation ریسک:
- Constitution اصل ۷ (Complexity Budget)
- Rule Engine فقط rule‌های declarative ارزیابی می‌کند
- Side effect‌ها (notify، transition) از طریق Event Bus — نه direct call
- هر rule در Metadata Kernel ثبت می‌شود (با version و dependency)

## Non-Goals (این کارها نمی‌کنیم)

- **ML-based rules:** خیر. Rule Engine rule-based است، نه ML.
- **Rule UI برای end-user در RC5:** فقط API. UI در RC6.
- **Distributed rule execution:** خیر. single-process.
- **Real-time rule evaluation:** خیر. trigger-based (on_create، on_update).

## Tool Independence (اصل ۱۱ Constitution)

این طراحی مبتنی بر:
- **Drools** (Java Rule Engine) — الگوی RETE algorithm
- **Easy Rules** (Java) — ساده‌تر، rule-based
- **Martin Fowler's "Should I use a Rules Engine?"** — بررسی trade-off‌ها

این طراحی **مستقل از AI** است. یک مهندس بدون AI می‌تواند آن را درک کند چون:
- الگوی Rule Engine در صنعت شناخته‌شده است
- Schema واضح و مستند است
- Integration points صریح هستند

## References

- Constitution اصل ۵ (Metadata منبع حقیقت)
- Constitution اصل ۷ (Complexity Budget)
- Constitution اصل ۱۱ (استقلال از ابزار)
- Drools Documentation
- Martin Fowler: "Should I use a Rules Engine?"
