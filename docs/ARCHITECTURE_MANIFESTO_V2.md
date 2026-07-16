# مانیفست معماری NewRay — نسخه ۲ (V2)

> **نسخه**: 2.0.0
> **تاریخ تدوین**: هم‌زمان با Phase 5 — RC1-D
> **مرجع قبلی**: `docs/ARCHITECTURE_MANIFESTO.md` (V1)
> **وضعیت**: مرجع نهایی معماری از تاریخ انتشار این سند؛ V1 فقط برای historiography نگه داشته می‌شود.

---

## ۰. چرا V2؟

مانیفست V1 روی **Metadata-Driven** بودن و سه موتور اصلی (Dynamic Form / Workflow / Report) تمرکز داشت و دو موتور (Rule Engine و Notification Engine) را در حالت «آینده» (Future) معرفی کرد. در طی فازهای توسعه بعدی، نیازهای زیر ظاهر شدند که فراتر از V1 هستند:

1. **فقدان مرکز واحد metadata**: تعاریف فرم، گردش کار، گزارش و قالب هر کدام در جدول جدا ذخیره می‌شوند و هیچ registry مرکزی برای کشف، بایگانی، نسخه‌بندی یکپارچه و کنترل دسترسی به آنها وجود ندارد.
2. **ارتباط نزدیک (Coupling) موتورها**: Workflow Engine مستقیماً `api.from('messages').insert(...)` صدا می‌زند و Notification Engine را دور می‌زند؛ Rule Engine هنوز وجود ندارد و قوانین داخل کد فرانت/بک‌اند هاردکد شده‌اند.
3. **نبود Expression Engine مستقل**: ارزیابی عبارات در سه جای مختلف تکرار شده است (`utils/fieldConditions.ts`، `services/workflowEngine.ts:evaluateCondition`، `services/reportTemplates.ts:evaluateTemplateExpression`) — این تضاد با اصل DRY V1 است.
4. **Security به‌عنوان لایه Cross-cutting نبود**: امنیت در V1 به‌صورت «لایه‌ها» توصیف شده بود اما به‌عنوان یک **موتور** قابل تنظیم با audit، مجوزهای ردیفی/فیلدی و policy engine تعریف نشده بود.
5. **Template Engine ضمنی**: قالب‌های report در `reportTemplates.ts` و قالب‌های فرم در `reportDefinitions.ts` و قالب‌های notification در کد inline بودند؛ یک موتور واحد قالب وجود نداشت.

V2 این فاصله‌ها را با **۱۰ موتور مستقل اما هماهنگ** پر می‌کند و **Metadata Registry** را به‌عنوان قلب پلتفرم معرفی می‌کند.

---

## ۱. اصول V2 (به‌روزرسانی‌شده)

| # | اصل | توضیح |
|---|------|--------|
| P1 | **Metadata-First** | هر رفتار قابل پیکربندی (فرم، گردش کار، گزارش، قانون، اعلان، قالب، مجوز) ابتدا به‌عنوان Metadata در Registry ثبت می‌شود، سپس توسط موتور مربوطه اجرا می‌گردد. |
| P2 | **Engine Independence** | هیچ موتوری مستقیماً جدول دیگری را write نمی‌کند مگر از طریق **Event Bus** یا یک **Typed Service Contract**. |
| P3 | **Single Source of Truth** | هر مفهوم (مثلاً تعریف فیلد، تعریف مرحله گردش کار، تعریف کانال اعلان) فقط در یک موتور تعریف می‌شود و سایر موتورها به آن ارجاع می‌دهند. |
| P4 | **Versioned & Snapshot-Backed** | هر metadata دارای `version` است و هر رکورد داده‌ای `schema_snapshot` زمان ثبت خود را نگه می‌دارد (Append-Only Versioning). |
| P5 | **Expression Sandboxing** | هیچ `eval`, `Function`, `vm.runInNewContext` با داده کاربر مجاز نیست؛ Expression Engine فقط یک AST امن با allowlist توابع اجرا می‌کند. |
| P6 | **Eventual Consistency برای Notifications** | اعلان‌ها در نهایت تحویل داده می‌شوند؛ موتورهای منتظر اعلان نباید transaction اصلی را block کنند. |
| P7 | **Audit-First** | هر تغییر state توسط هر موتور باید یک رکورد audit تولید کند (چه موفق، چه ناموفق). |
| P8 | **Idempotent Side-Effects** | هر side-effect (ارسال ایمیل، صدور دستور کار PM، ثبت notification) باید `idempotency_key` داشته باشد تا retry بی‌خطر باشد. |
| P9 | **Permission-Aware Execution** | هر موتور قبل از اجرا، از Security Engine مجوز `(action, resource, ctx)` را می‌گیرد؛ هیچ موتوری فرض نمی‌کند که فرانت از قبل فیلتر کرده است. |
| P10 | **Observable by Default** | هر اجرای موتور یک `trace_id`، `engine_name`، `duration_ms` و `outcome` در `system_logs` ثبت می‌کند. |

---

## ۲. نقشه ۱۰ موتوره

```
                              ┌──────────────────────────────────┐
                              │       Metadata Registry          │
                              │  (Single Source of Truth)        │
                              └──────┬───────────────┬───────────┘
                                     │               │
            ┌────────────────────────┼───────────────┼────────────────────┐
            │                        │               │                    │
            ▼                        ▼               ▼                    ▼
   ┌─────────────────┐    ┌─────────────────┐  ┌──────────────┐  ┌────────────────┐
   │ Dynamic Form    │    │ Workflow        │  │ Report       │  │ Template       │
   │ Engine          │    │ Engine          │  │ Engine       │  │ Engine         │
   └────────┬────────┘    └────────┬────────┘  └──────┬───────┘  └────────┬───────┘
            │                      │                  │                   │
            │                      │                  │                   │
            ▼                      ▼                  ▼                   ▼
       ┌────────────────────────────────────────────────────────────────────┐
       │                       Expression Engine                              │
       │            (Shared AST evaluator — showIf, computed, rules)          │
       └────────────────────────────────────────────────────────────────────┘
                                     ▲
                                     │
   ┌─────────────────┐    ┌─────────────────┐  ┌──────────────┐  ┌────────────────┐
   │ Rule Engine     │    │ Notification    │  │ Security     │  │ Event Bus      │
   │                 │    │ Engine          │  │ Engine       │  │                │
   └────────┬────────┘    └────────┬────────┘  └──────┬───────┘  └────────┬───────┘
            │                      │                  │                   │
            └─────────────────────┴──────────────────┴───────────────────┘
                                     │
                                     ▼
                       ┌─────────────────────────┐
                       │   All Engines publish    │
                       │   & subscribe via Bus    │
                       └─────────────────────────┘
```

**قانون طلایی**: فلش‌ها در نمودار بالا نشان‌دهنده‌ی **وابستگی read-runtime** هستند. برای **write** و **side-effect** همه موتورها از Event Bus استفاده می‌کنند.

---

## ۳. تعریف ۱۰ موتور

برای هر موتور شش بخش تعریف می‌شود: **مسئولیت**، **ورودی**، **خروجی**، **وابستگی‌ها**، **چرخه عمر**، **قوانین طراحی**.

---

### ۳.۱. موتور ۱ — Metadata Registry

#### مسئولیت
مرکز واحد کشف، ذخیره، نسخه‌بندی و سرو metadata برای همه موتورها. هیچ موتوری تعریف فرم/گردش‌کار/گزارش/قالب/قانون را مستقیماً از جدول خودش نمی‌خواند؛ همگی از Registry می‌گیرند. Registry انواع metadata را در یک **Type Discriminator** مدیریت می‌کند: `form_definition`، `workflow_definition`، `report_definition`، `template_definition`، `rule_definition`، `notification_template`، `permission_policy`، `kpi_definition`، `menu_item`، `coding_format`.

#### ورودی
- **درخت Login/Session** کاربر (برای فیلتر دسترسی به metadata draft/published).
- **Query**: `{ kind, key, version?, status='published'|'draft', scope? }`.
- **Write** (فقط admin یا صاحب metadata): `{ kind, key, schema_json, change_log, is_major? }`.

#### خروجی
- **Read**: `{ id, kind, key, version, status, schema_json, schema_snapshot (در زمان publish), created_by, published_at, previous_version_id }`.
- **Event**: `metadata.published.v1`, `metadata.reverted.v1`, `metadata.archived.v1`.

#### وابستگی‌ها
- **Security Engine**: برای مجوز `metadata:<kind>:read|write|publish|archive`.
- **Event Bus**: برای اعلام انتشار/بازگشت نسخه.
- هیچ وابستگی به سایر موتورهای بیزینسی ندارد (zero business coupling — این ویژگی Registry است که آن را به ستون فقرات تبدیل می‌کند).

#### چرخه عمر
1. **Draft**: یک نسخه جدید با `status='draft'` ایجاد می‌شود. قابل ویرایش، قابل پیش‌نمایش.
2. **Validate**: قبل از Publish، schema با JSON Schema متناظر `kind` اعتبارسنجی می‌شود.
3. **Publish**: یک تراکنش اتمیک: نسخه فعلی `is_published=false`، نسخه جدید `is_published=true`، `previous_version_id` ثبت می‌شود.
4. **Snapshot Freeze**: در زمان Publish یک `schema_snapshot` immutable ذخیره می‌شود (هیچ‌گاه تغییر نمی‌کند).
5. **Runtime Read**: موتورها همیشه نسخه `published` را می‌خوانند مگر اینکه صراحتاً `version=X` یا `status='draft'` درخواست کنند (Preview Mode).
6. **Archive**: نسخه‌های قدیمی بعد از N نسخه یا M روز به جدول `metadata_archive` منتقل می‌شوند (هرگز حذف فیزیکی نمی‌شوند).
7. **Revert**: ساخت نسخه جدیدی از محتوای نسخه قدیمی (نه overwrite). این یک نسخه جدید است، نه undo.

#### قوانین طراحی
- **Append-Only**: هیچ `UPDATE` روی `schema_json` مجاز نیست؛ همیشه `INSERT` نسخه جدید.
- **Immutable Snapshot**: ستون `schema_snapshot` در `*_records` بعد از INSERT هرگز UPDATE/DELETE نمی‌شود.
- **Single Published Version**: در هر لحظه حداکثر یک نسخه `is_published=true` برای یک `(kind, key)` وجود دارد (DB constraint partial unique).
- **No Business Logic**: Registry فقط ذخیره و کشف می‌کند؛ هیچ پردازش بیزینسی روی محتوا انجام نمی‌دهد.
- **Cacheable**: خروجی Read برای نسخه `published` با کلید `kind:key:version` در cache نگه‌داری می‌شود و با event `metadata.published.v1` invalidate می‌شود.
- **Soft-Delete via Archive**: حذف منطقی = `archived_at` + `archived_by`؛ رکوردهای archive شده از Read پیش‌فرض حذف می‌شوند اما با `?include_archived=true` قابل دسترسی‌اند.

**جداول پیشنهادی**:
```
metadata_registry (
  id uuid pk,
  kind text not null,                  -- 'form_definition' | 'workflow_definition' | ...
  key text not null,                   -- business key, e.g. 'shift_handover'
  current_version_id uuid,             -- FK to metadata_versions
  published_version_id uuid,           -- FK to metadata_versions (immutable pointer)
  created_at timestamptz,
  archived_at timestamptz null,
  unique(kind, key) where archived_at is null
)
metadata_versions (
  id uuid pk,
  registry_id uuid fk,
  version int not null,
  schema_json jsonb not null,
  schema_snapshot jsonb not null,      -- frozen at publish time
  status text check (status in ('draft','published','archived')),
  change_log text,
  created_by uuid fk,
  created_at timestamptz,
  published_by uuid null,
  published_at timestamptz null,
  previous_version_id uuid null fk,
  unique(registry_id, version)
)
```

---

### ۳.۲. موتور ۲ — Dynamic Form Engine

#### مسئولیت
تبدیل فرم‌ها به **رابط کاربری قابل اجرا** و **اعتبارسنجی** و **ذخیره payload** با snapshot. موتور «فرم» فقط فرم را رندر و validate می‌کند؛ منطق بیزینسی (مثلاً «بعد از ذخیره، گردش کار را شروع کن») از طریق Event Bus انجام می‌شود.

#### ورودی
- **Schema**: از Metadata Registry با `kind='form_definition'`.
- **Values**: `Record<string, unknown>` که کاربر وارد کرده است.
- **Context**: `{ user, mode: 'create'|'edit'|'view'|'preview', recordId?, snapshotVersion? }`.

#### خروجی
- **Render Tree**: ساختار قابل رندر شامل tabs → sections → fields (با در نظر گرفتن `showIf`، `requiredIf`، `permissions`).
- **Validation Result**: `{ ok: boolean, errors: Array<{ fieldKey, message, severity }>, warnings }`.
- **Persisted Record**: `{ id, definition_id, version, payload, schema_snapshot, created_by, created_at }`.
- **Events**: `form.submitted.v1`, `form.saved.draft.v1`, `form.field.changed.v1` ( فقط در صورت subscribe).

#### وابستگی‌ها
- **Metadata Registry**: برای دریافت `form_definition`.
- **Expression Engine**: برای ارزیابی `showIf`، `requiredIf`، `computed`.
- **Template Engine**: برای رندر `label`، `help_text`، `placeholder` با متغیرهای context.
- **Security Engine**: برای فیلتر فیلدها بر اساس `permissions.view` و `permissions.edit` بر اساس نقش کاربر.
- **Event Bus**: برای انتشار رویداد ذخیره/ثبت فرم (Workflow Engine و Notification Engine مشترک می‌شوند).

#### چرخه عمر
1. **Load**: Schema از Registry با `version=published` خوانده می‌شود (یا snapshot نسخه قدیمی برای recordهای قدیمی).
2. **Permission Filter**: فیلدهایی که کاربر مجوز `view` ندارد حذف می‌شوند؛ فیلدهای بدون مجوز `edit` readonly می‌شوند.
3. **Initial Compute**: فیلدهای `computed` با Expression Engine محاسبه و در formValue قرار می‌گیرند.
4. **Render**: هر فیلد با `showIf` ارزیابی می‌شود؛ فقط فیلدهای visible رندر می‌شوند.
5. **User Interaction**: با هر تغییر، `computed` وابسته دوباره محاسبه می‌شود (topological order).
6. **Validate**: در زمان submit، `validateDynamicFormWithErrors` اجرا می‌شود؛ خطاها به‌صورت آرایه برمی‌گردند (نه alert).
7. **Persist**: payload با `schema_snapshot` (همان نسخه‌ای که بر اساس آن validate شده) ذخیره می‌شود.
8. **Emit**: `form.submitted.v1` روی Event Bus منتشر می‌شود.

#### قوانین طراحی
- **No Hardcoded Forms**: هیچ فرم ثابتی با JSX ساخته نمی‌شود مگر صفحات admin کوچک (bootstrap) و صفحات login/change-password.
- **Schema Snapshot Per Record**: هر رکورد یک کپی از schema زمان ثبت دارد تا تغییرات بعدی فرم، رکوردهای قدیمی را خراب نکند.
- **Validation = Pure Function**: `validate(schema, values) -> errors`؛ بدون side-effect، قابل تست واحد.
- **Field-Level Permissions**: هر فیلد می‌تواند `permissions: { view: UserRole[], edit: UserRole[] }` داشته باشد.
- **No Direct DB Writes**: Form Engine مستقیماً جدول `*_records` را write نمی‌کند؛ این کار توسط Repository Service انجام می‌شود که snapshot را هم اضافه می‌کند.
- **Performance**: رندر اولیه فرم با ۵۰ فیلد باید < ۱۰۰ms باشد؛ با ۲۰۰ فیلد < ۳۰۰ms. (Virtualization برای repeatable sections.)
- **Computed Field Loop Prevention**: حلقه وابستگی computed fields باید قبل از اجرا detect شود (topological sort + cycle detection در زمان Publish schema).
- **Lookup Filters Security**: فیلتر lookup روی جدول دیگر باید از Security Engine بگذرد تا leakage داده نشود.

---

### ۳.۳. موتور ۳ — Workflow Engine

#### مسئولیت
اجرای گردش کار چندمرحله‌ای (multi-step workflow) روی یک entity (مثلاً report، work order، purchase request). موتور **کارتابل**، **انتقال مرحله**، **مجوز اقدام**، و **تاریخچه** را مدیریت می‌کند. این موتور **داده‌های بیزینسی را تغییر نمی‌دهد** — فقط state فرآیند را پیش می‌برد.

#### ورودی
- **Workflow Definition**: از Registry با `kind='workflow_definition'` شامل `steps[]` و `actions[]` و `conditions[]`.
- **Cartable Item**: `{ id, module, tracking_code, current_step_id, assignee_role, assignee_id, initiator_id, data }`.
- **Action Invocation**: `{ itemId, actionId, actor, comment?, attachments? }`.

#### خروجی
- **Resolved Route**: `{ nextStepId, assigneeRole, assigneeUserId }`.
- **Updated Cartable Item**: با `current_step_id`، `assignee_*` و `status` جدید.
- **History Record**: در `workflow_history` (immutable).
- **Events**: `workflow.started.v1`, `workflow.step_changed.v1`, `workflow.finished.v1`, `workflow.escalated.v1`.

#### وابستگی‌ها
- **Metadata Registry**: برای `workflow_definition`.
- **Expression Engine**: برای ارزیابی `conditions` روی `action` (مثلاً «اگر amount > 10M تومان، انتقال به مدیر مالی»).
- **Security Engine**: برای `userCanPerformWorkflowAction(action, user, item)`.
- **Notification Engine**: از طریق Event Bus (نه مستقیم). موتور Workflow فقط `workflow.step_changed.v1` را emit می‌کند؛ Notification Engine مشترک می‌شود و پیام می‌سازد.
- **Template Engine**: برای ساخت title/subject آیتم کارتابل از template.
- **Event Bus**: الزامی.

#### چرخه عمر
1. **Start**: `startWorkflow(moduleKey, data, initiator, trackingCode, title)` یک cartable_item با `current_step_id=initial_step` می‌سازد و `workflow.started.v1` را emit می‌کند.
2. **Route Resolution**: هنگام انجام action، `resolveActionRoute(action, data)` با ترتیب conditions اولین شرط برقرار را برمی‌گرداند (first-match).
3. **Permission Check**: `userCanPerformWorkflowAction` بررسی می‌کند که کاربر فعلی مجاز است این action را روی این item انجام دهد.
4. **State Transition**: در یک تراکنش اتمیک: `current_step_id` و `assignee_*` به‌روزرسانی، یک رکورد در `workflow_history` insert، و event emit.
5. **Side-Effects via Bus**: Notification، Rule Engine، و Report Engine روی event مشترک می‌شوند. موتور Workflow منتظر نتیجه آنها **نیست**.
6. **Finish**: وقتی `nextStepId='FINISH'`، status به `completed` تغییر می‌کند و `workflow.finished.v1` emit.
7. **History Read**: `workflow_history` برای audit immutable است.

#### قوانین طراحی
- **Definition vs Runtime Separation**: تعریف workflow در Registry؛ runtime state در `cartable_items` و `workflow_history`. این دو جدول هرگز برای تعریف استفاده نمی‌شوند.
- **No Direct Notification**: موتور Workflow هرگز `messages.insert` یا `notifications.insert` صدا نمی‌زند (برخلاف وضعیت فعلی V1 — این یک retrofit الزامی است).
- **First-Match Conditions**: در یک action با چند condition، اولین match برنده است. ترتیب conditions در Registry معتبر است.
- **Idempotent Action**: یک action با همان `actor` و همان `(itemId, actionId)` در یک پنجره ۵ ثانیه‌ای نباید دوباره state را تغییر دهد (idempotency_key).
- **Audit Everything**: هر action حتی ناموفق در `workflow_history` با `outcome='success'|'denied'|'error'` ثبت می‌شود.
- **No Business Data Mutation**: موتور فقط state فرآیند را عوض می‌کند؛ مثلاً `work_orders.status` را تغییر نمی‌دهد (این کار بر عهده یک subscriber بیزینسی است که روی `workflow.step_changed.v1` مشترک می‌شود).
- **Parallel Branching**: در V2 هنوز single-path است؛ parallel branching در V3 با addition `step.parallel_branches[]` پشتیبانی می‌شود.
- **Reassignment via Admin**: admin می‌تواند `assignee_id` را override کند؛ این کار یک رکورد `workflow_history` با `outcome='reassigned'` تولید می‌کند.

---

### ۳.۴. موتور ۴ — Rule Engine

#### مسئولیت
اجرای **قوانین شرطی** (if-then) که توسط admin تعریف می‌شوند و در زمان یک **trigger** ارزیابی می‌گردند. Rule Engine مستقل از Workflow است: قوانین در همان مرحله هم می‌توانند اثر بگذارند (مثلاً «اگر اولویت بحرانی است → notification فوری»). قوانین در کد هاردکد **نمی‌شوند**.

#### ورودی
- **Rule Definitions**: از Registry با `kind='rule_definition'` شامل `trigger`, `condition`, `actions[]`, `target`, `priority`, `enabled`.
- **Event Payload**: وقتی یک event روی Bus منتشر می‌شود (مثلاً `form.submitted.v1`)، Rule Engine تمام rule‌هایی که `trigger.event` مطابق است را load می‌کند.
- **Context**: `{ actor, entity, before, after, metadata }`.

#### خروجی
- **Actions Executed**: هر rule که condition آن برقرار است، یک یا چند action اجرا می‌کند: `send_notification`, `create_record`, `update_field`, `start_workflow`, `call_webhook`, `escalate`.
- **Rule Audit**: در `rule_executions` با `rule_id, trigger_event, condition_result, actions_taken, duration_ms`.
- **New Events**: هر action ممکن است event جدیدی emit کند (با protection ضد loop: depth limiter + seen-set).

#### وابستگی‌ها
- **Metadata Registry**: برای rule definitions.
- **Expression Engine**: برای ارزیابی condition.
- **Event Bus**: هم subscriber (به triggers) و هم publisher (از side-effects).
- **Notification Engine**: برای action `send_notification`.
- **Workflow Engine**: برای action `start_workflow` (با فراخوانی service contract، نه مستقیم).
- **Security Engine**: برای مجوز اجرای rule (فقط admin می‌تواند rule را enable/disable کند؛ اجرای rule با system identity است).

#### چرخه عمر
1. **Subscribe**: Rule Engine در startup روی Bus به triggerهای فعال subscribe می‌کند.
2. **Event Receipt**: وقتی event می‌رسد، rule‌های مرتبط load می‌شوند (cache شده بر اساس `trigger.event`).
3. **Condition Evaluation**: برای هر rule، Expression Engine `condition` را روی `event.payload` ارزیابی می‌کند.
4. **Action Execution**: actionهای rule به ترتیب `priority` (کمترین عدد = بالاترین اولویت) و سپس به ترتیب تعریف اجرا می‌شوند.
5. **Audit**: هر rule اجرا شده (چه موفق چه ناموفق) در `rule_executions` ثبت می‌شود.
6. **Loop Protection**: اگر یک rule در ۵ ثانیه بیش از ۱۰ بار روی همان entity trigger شود، آن rule برای آن entity به‌صورت خودکار غیرفعال می‌شود (circuit breaker) و یک `rule.circuit_broken.v1` emit.

#### قوانین طراحی
- **No Code in Rules**: rule فقط reference می‌کند (condition از Expression Engine، action از catalog). هیچ snippet جاوااسکریپت در rule ذخیره نمی‌شود.
- **Side-Effects via Catalog**: actionها یک enum بسته‌اند: `send_notification | create_record | update_field | start_workflow | call_webhook | escalate | set_field`. اضافه‌کردن action جدید نیاز به کد دارد.
- **System Identity Execution**: rule با هویت سیستم اجرا می‌شود، نه با هویت actorِ trigger. این یعنی rule می‌تواند روی داده‌ای دست بزند که actor حق دسترسی به آن را ندارد — برای همین باید admin-only تعریف شود.
- **Audit Mandatory**: هر اجرا، حتی خالی (هیچ condition برقرار نبود)، audit log دارد.
- **Deterministic**: rule اجرای دوم روی همان event با همان payload باید دقیقاً همان نتیجه را بدهد. به این معنا actionها idempotent باشند.
- **Performance Budget**: ارزیابی همه ruleهای یک trigger باید < ۵۰ms باشد (با cache). اگر بیشتر شد، ruleها باید به batch تبدیل شوند.
- **Dry-Run Mode**: هر rule می‌تواند `mode='dry_run'` داشته باشد؛ در این حالت condition ارزیابی می‌شود و actionها در audit ثبت می‌شوند اما اجرا نمی‌گردند (برای تست قبل از publish).
- **Versioning**: rule در Registry append-only است؛ rule_execution به `rule_version_id` ارجاع می‌دهد تا بعداً بدانیم کدام نسخه rule اجرا شده.

---

### ۳.۵. موتور ۵ — Event Bus

#### مسئولیت
انتشار و تحویل رویدادها بین موتورها به‌صورت **decoupled**. موتور منتشرکننده نمی‌داند چه کسی subscribe کرده؛ موتور مشترک نمی‌داند چه کسی منتشر کرده. این موتور **اتصال سست** (loose coupling) را تضمین می‌کند.

#### ورودی
- **Publish**: `{ name: 'form.submitted.v1', payload, actor, trace_id, occurred_at }`.
- **Subscribe**: `{ filter: { name?, payload_matcher? }, handler, dead_letter_queue? }`.
- **Ack/Nack**: subscriber پس از پردازش ack یا nack می‌دهد.

#### خروجی
- **Delivery**: تحویل event به همه subscriberهای match شده.
- **Dead Letter**: اگر subscriber پس از N retry موفق نشد، event به `event_dlq` می‌رود.
- **Audit**: در `event_log` (immutable).

#### وابستگی‌ها
- **Security Engine**: برای authorization publish (آیا این موتور مجاز است این event را publish کند؟).
- **Metadata Registry**: برای کشف تعریف event‌ها (schema validation روی payload).
- هیچ وابستگی به موتورهای بیزینسی ندارد.

#### چرخه عمر
1. **Publish**: یک موتور `bus.publish(event)` صدا می‌زند. Bus event را در `event_log` insert می‌کند (append-only) و سپس آن را به یک in-process queue (یا Redis Stream در آینده) می‌فرستد.
2. **Routing**: Bus subscriberهای فعال برای این event name را پیدا می‌کند.
3. **Delivery**: event به ترتیب registration به هر subscriber تحویل داده می‌شود. تحویل **at-least-once** است (نه exactly-once).
4. **Ack**: subscriber باید در عرض `timeout` (پیش‌فرض ۵s) ack بدهد؛ وگرنه event دوباره تحویل داده می‌شود.
5. **Retry**: در صورت nack یا timeout، Bus با exponential backoff (1s, 2s, 4s, 8s, 16s) retry می‌کند.
6. **DLQ**: پس از ۵ retry ناموفق، event به `event_dlq` می‌رود و یک `event.dlq.v1` emit.
7. **Audit**: همیشه در `event_log` ثبت می‌شود (حتی اگر هیچ subscriberی نباشد).

#### قوانین طراحی
- **At-Least-Once**: همه subscriberها باید idempotent باشند. Bus تضمین exactly-once نمی‌دهد.
- **No Synchronous Blocking**: publish هرگز منتظر subscriber نمی‌ماند (fire-and-forget از نگاه publisher). اگر نتیجه لازم است، از RPC استفاده شود نه event.
- **Schema Validation**: event payload در زمان publish با schema ثبت‌شده در Registry اعتبارسنجی می‌شود؛ نامعتبر → publish reject.
- **Versioned Names**: event name همیشه شامل version است: `entity.action.v1`, `entity.action.v2`. تغییر breaking در payload یعنی `.v2`.
- **Trace ID Propagation**: هر event یک `trace_id` دارد که در audit، logs، و eventهای downstream منتقل می‌شود (distributed tracing).
- **No Business Logic in Bus**: Bus فقط route می‌کند؛ هیچ transform یا enrichment روی payload انجام نمی‌دهد.
- **Backpressure**: اگر queue بیش از threshold پر شود، Bus می‌تواند publish را reject کند (429) و publisher باید retry کند.
- **Local Implementation**: در فاز فعلی، Bus یک in-process EventEmitter است با persistent log در `event_log`. در آینده به Redis Stream یا Kafka مهاجرت می‌کند بدون تغییر interface.

---

### ۳.۶. موتور ۶ — Expression Engine

#### مسئولیت
ارزیابی **عبارات امن** (expressions) که در metadata استفاده می‌شوند: `showIf`, `requiredIf`, `computed`, `validation.rule`, `condition` در workflow و rule. این موتور **مستقل** و **یکتا** است — هیچ جای دیگری ارزیابی expression مجاز نیست (DRY).

#### ورودی
- **Expression**: یک رشته به فرمت DSL یا یک AST.
- **Context**: `Record<string, unknown>` شامل متغیرهای موجود (مثلاً مقادیر فرم، properties رکورد، پارامترهای runtime).
- **Mode**: `'eval' | 'validate' | 'compile'`.

#### خروجی
- **Eval**: یک مقدار primitive (`string | number | boolean | null`).
- **Validate**: `{ ok: boolean, errors: string[], referenced_vars: string[] }`.
- **Compile**: یک تابع خالص `(context) => value` (در صورت امکان برای performance).

#### وابستگی‌ها
- هیچ وابستگی به موتورهای بیزینسی ندارد. فقط به **Security Engine** برای مجوز access به یک context variable (مثلاً متغیر `user.role` فقط در context‌های خاص قابل دسترسی است).

#### چرخه عمر
1. **Parse**: expression به AST تبدیل می‌شود. اگر parse ناموفق باشد، خطا با location (line, col).
2. **Static Validate**: در زمان Publish در Registry، expression با context schema اعتبارسنجی می‌شود: فقط متغیرهای شناخته‌شده، فقط توابع allowlist، فقط operatorهای مجاز.
3. **Compile** (اختیاری): AST به یک closure کامپایل می‌شود برای ارزیابی سریع.
4. **Eval**: در runtime با context واقعی اجرا می‌شود.
5. **Timeout**: هر ارزیابی بیش از ۵۰ms طول بکشد، abort می‌شود (protection در برابر pathological inputs).

#### قوانین طراحی
- **No eval / Function / vm**: مطلقاً. هیچ کد JavaScript به‌صورت dynamic اجرا نمی‌شود.
- **Allowlist Functions**: فقط توابع تعریف‌شده در `expression_functions` قابل استفاده‌اند: `now`, `today`, `len`, `sum`, `avg`, `min`, `max`, `coalesce`, `round`, `format_date`, `format_number`, `contains`, `iif`, `switch`. اضافه‌کردن تابع جدید = نسخه‌بندی.
- **Operator Set**: `==, !=, >, >=, <, <=, &&, ||, !, +, -, *, /, %, in, contains, matches` (با regex پیش‌کامپایل).
- **No Side Effects**: ارزیابی هرگز state خارجی را تغییر نمی‌دهد. تماماً pure.
- **No Network/DB**: هیچ access به دیتابیس یا API در داخل expression مجاز نیست (اگر نیاز است، از lookup field با pre-populated context استفاده شود).
- **Sandbox by Design**: AST walker به‌صورت صریح فقط node typeهای مجاز را اجرا می‌کند؛ هر node ناشناخته = خطا.
- **Deterministic**: همان expression با همان context باید همان خروجی را بدهد، مگر اینکه صراحتاً از `now()` یا `today()` استفاده شده باشد.
- **Size Limit**: هر expression حداکثر ۲KB و حداکثر ۵۰ node. این برای جلوگیری از DSL bombs است.
- **Cycle Protection در Computed**: اگر computed field به خودش یا یک چرخه ارجاع دهد، در زمان Publish باید detect شود و publish reject گردد.
- **Single Engine**: در V1 سه پیاده‌سازی موازی وجود داشت (`fieldConditions`, `workflowEngine.evaluateCondition`, `reportTemplates.evaluateTemplateExpression`). در V2 فقط این موتور مجاز است؛ بقیه باید به آن migrate شوند.

---

### ۳.۷. موتور ۷ — Report Engine

#### مسئولیت
تولید گزارش‌ها (tabular, chart, dashboard, export) از روی Metadata تعریف گزارش و داده‌های موجود. Report Engine شامل سه زیر-ماژول است: **Query Builder** (ساخت SELECT امن)، **Aggregator** (group by, sum, avg, count)، و **Renderer** (با Template Engine).

#### ورودی
- **Report Definition**: از Registry با `kind='report_definition'` شامل `fields[]`, `filters[]`, `groups[]`, `aggregates[]`, `sort[]`, `template_id`, `export_formats[]`.
- **Parameters**: مقادیر runtime از کاربر (مثلاً بازه تاریخ، تجهیز، شیفت).
- **Context**: `{ user, locale, timezone }`.

#### خروجی
- **Result Set**: آرایه‌ای از ردیف‌ها به‌هم با metadata ستون‌ها (label, type, format).
- **Rendered Output**: HTML (در فرانت)، PDF، Excel، یا CSV.
- **Events**: `report.generated.v1`, `report.exported.v1`.

#### وابستگی‌ها
- **Metadata Registry**: برای report definition و template reference.
- **Template Engine**: برای رندر خروجی (HTML، PDF، Excel).
- **Expression Engine**: برای ارزیابی `filters` داینامیک (مثلاً «تاریخ بزرگتر از پارامتر X»).
- **Security Engine**: برای مجوز `report:<key>:read` و RLS روی جداول منبع.
- **Event Bus**: برای انتشار `report.generated.v1` (Rule Engine ممکن است trigger شود).
- **Database Connection**: از طریق Repository Service با parameterized SQL (هیچ SQL هاردکد در definition مجاز نیست).

#### چرخه عمر
1. **Load Definition**: report_definition از Registry خوانده می‌شود.
2. **Parameter Validation**: پارامترهای runtime با schema پارامترها اعتبارسنجی می‌شوند.
3. **Permission Check**: آیا کاربر مجوز `report:<key>:read` دارد؟
4. **Query Build**: SELECT از جدول منبع با filters، sort، pagination — همه parameterized و با allowlist ستون/جدول.
5. **Aggregation**: اگر `groups[]` وجود دارد، GROUP BY در SQL یا در-memory aggregation.
6. **Render**: Result set با Template Engine به HTML/PDF/Excel رندر.
7. **Cache** (اختیاری): result با کلید `report:<key>:<params_hash>` در cache با TTL ۵ دقیقه.
8. **Emit**: `report.generated.v1` روی Bus.

#### قوانین طراحی
- **No Hardcoded SQL**: تمام SQL از definition ساخته می‌شود؛ هیچ `SELECT * FROM ...` هاردکد در کد گزارش مجاز نیست.
- **Allowlist Tables/Columns**: Query Builder فقط جدول/ستون‌های ثبت‌شده در `report_data_sources` (Registry) را قبول می‌کند.
- **Parameterized Only**: هیچ string concatenation در SQL مجاز نیست. Identifier با quoting و allowlist، value با bind parameter.
- **Row Limit**: هر گزارش حداکثر ۱۰٬۰۰۰ ردیف برمی‌گرداند مگر صراحتاً limit بالاتر با admin approval ست شده باشد.
- **Timeout**: هر query باید < ۵ ثانیه تمام شود؛ وگرنه abort و خطای فارسی.
- **Snapshot for Audit**: اگر report حساس است (مالی، HSE)، result set در `report_audit` ذخیره می‌شود تا بعداً قابل بازتولید باشد.
- **Export Idempotent**: تولید PDF دوبار از همان params باید byte-identical نباشد (به‌خاطر timestamp header) اما محتوای داده یکسان باشد.
- **No Side-Effects**: report فقط می‌خواند؛ هیچ write به دیتابیس (مثلاً increment view count) مجاز نیست مگر از طریق Bus.
- **Pagination Mandatory**: report با > ۱۰۰ ردیف باید pagination سمت سرور داشته باشد.

---

### ۳.۸. موتور ۸ — Template Engine

#### مسئولیت
رندر **قالب‌های متنی و ساختاری** برای چهار مصرف: **Form labels/help**، **Report layout**، **Notification body**، **Email/PDF**. Template Engine از Expression Engine برای interpolation و از Registry برای تعریف template استفاده می‌کند.

#### ورودی
- **Template Definition**: از Registry با `kind='template_definition'` شامل `type`, `body`, `params[]`, `format`.
- **Variables**: مقادیر runtime (مثلاً `{ user, record, params }`).
- **Format**: `'text' | 'html' | 'markdown' | 'xlsx_layout' | 'pdf_layout'`.

#### خروجی
- **Rendered String/Structure**: متن نهایی (برای notification/email) یا ساختار (برای report band layout).

#### وابستگی‌ها
- **Metadata Registry**: برای template definitions.
- **Expression Engine**: برای `{{ expression }}` interpolation و `{% if %}...{% endif %}` کنترل جریان.
- **Security Engine**: برای sandbox — template فقط به متغیرهای allowlist دسترسی دارد.

#### چرخه عمر
1. **Load**: template definition از Registry با `version=published`.
2. **Validate Vars**: متغیرهای ورودی با `params[]` اعتبارسنجی می‌شوند (نوع، required).
3. **Parse**: template body به AST (متن ثابت + interpolation + control flow) تبدیل.
4. **Render**: AST با متغیرها اجرا می‌شود. هر `{{ }}` به Expression Engine فرستاده می‌شود.
5. **Sanitize** (برای HTML): خروجی HTML با allowlist tags/attrs تمیز می‌شود (نه `dangerouslySetInnerHTML`).
6. **Return**: رشته/ساختار نهایی.

#### قوانین طراحی
- **Mustache-like Syntax**: `{{ expr }}` برای interpolation، `{% if expr %}...{% endif %}` برای شرط، `{% for item in list %}...{% endfor %}` برای حلقه. هیچ logic پیچیده‌تر (مثل `{% macro %}`) در V2 پشتیبانی نمی‌شود.
- **HTML Sanitization**: templateهای `type='html'` حتماً از sanitizer (DOMPurify یا معادل) عبور می‌کنند. هیچ `dangerouslySetInnerHTML` بدون sanitize.
- **No File Includes**: template نمی‌تواند `{% include 'other.tmpl' %}` کند مگر با reference به Registry (`{! template_id !}`) — این یک explicit reference است.
- **Size Limit**: هر template حداکثر ۲۵۶KB. خروجی رندر حداکثر ۵MB.
- **Deterministic**: همان template با همان vars = همان خروجی (مگر با `now()`).
- **No Code Execution**: template فقط structural است. هیچ eval. هیچ script tag در HTML خروجی (حتی از سمت کاربر).
- **Locale-aware**: template می‌تواند `locale` داشته باشد؛ انتخاب بین چند نسخه با `?locale=fa` یا `?locale=en`.
- **Versioned References**: اگر template A به template B ارجاع می‌دهد، نسخه B در زمان رندر A ثبت می‌شود (snapshot) تا بازتولید بعدی ممکن باشد.

---

### ۳.۹. موتور ۹ — Notification Engine

#### مسئولیت
تحویل اعلان‌ها به کاربران در **چند کانال**: in-app, email, SMS, push, webhook. موتور **محتوای اعلان را نمی‌سازد** — آن را از Template Engine می‌گیرد. موتور **routing و delivery** را مدیریت می‌کند.

#### ورودی
- **Notification Request**: از Event Bus (subscriber) یا مستقیم از موتورها: `{ recipient, channel, template_id, template_vars, priority, idempotency_key }`.
- **Recipient**: `{ user_id | role | group_id | 'ALL' }` + canal preferences.
- **Channel Policy**: از Registry با `kind='notification_policy'` (مثلاً «اولویت بحرانی = in-app + SMS»).

#### خروجی
- **Notification Records**: در `notifications` (in-app) و `notification_deliveries` (برای هر کانال یک ردیف).
- **Actual Delivery**: ایمیل فرستاده می‌شود، SMS ارسال می‌شود، push زده می‌شود.
- **Events**: `notification.delivered.v1`, `notification.failed.v1`, `notification.read.v1`.

#### وابستگی‌ها
- **Event Bus**: برای دریافت triggers (مثلاً `workflow.step_changed.v1` باعث notification می‌شود).
- **Template Engine**: برای ساخت title/body از template.
- **Metadata Registry**: برای notification_policy و notification_template.
- **Security Engine**: برای مجوز ارسال به role/ALL (فقط admin می‌تواند به ALL بفرستد).
- **External Providers**: SMTP (email), Kavenegar/Farapayamak (SMS), FCM (push), HTTP (webhook).

#### چرخه عمر
1. **Subscribe**: Notification Engine در startup روی eventهای notification-related subscribe می‌کند (مثلاً `workflow.step_changed.v1`, `rule.action.send_notification`).
2. **Resolve Recipients**: اگر recipient یک role یا group باشد، اعضا expand می‌شوند.
3. **Channel Selection**: بر اساس notification_policy و اولویت، کانال‌ها انتخاب می‌شوند.
4. **Render Template**: با Template Engine، title/body ساخته می‌شوند.
5. **Persist Intent**: یک رکورد در `notifications` و برای هر کانال یک رکورد در `notification_deliveries` با `status='pending'`.
6. **Dispatch**: ارسال به provider.
7. **Ack/Retry**: اگر provider موفق شد `status='delivered'`؛ وگرنه retry با exponential backoff.
8. **DLQ**: پس از ۳ retry ناموفق، `status='failed'` و `notification.failed.v1` emit.
9. **Read Tracking**: وقتی کاربر اعلان را خواند، `notification.read.v1` emit (Rule Engine ممکن است trigger شود — مثلاً «اگر کاربر اعلان بحرانی را در ۱ ساعت نخواند → SMS»).

#### قوانین طراحی
- **Multi-Channel Atomicity**: یک notification request که در ۳ کانال باید برود، یک intent record + سه delivery record دارد. شکست یک کانال روی بقیه تأثیر نمی‌گذارد.
- **Idempotency Key**: هر notification یک `idempotency_key` دارد؛ duplicate publish → deduplication. این برای at-least-once Bus ضروری است.
- **User Preferences**: کاربر می‌تواند کانال‌ها را در settings خاموش/روشن کند (مثلاً «email را غیرفعال کن»). این تنظیمات در `user_notification_preferences`.
- **Rate Limiting per Recipient**: یک کاربر نباید در ۱ دقیقه بیش از ۱۰ اعلان دریافت کند (coalescing). اعلان‌های بحرانی از این محدودیت مستثنی هستند.
- **Quiet Hours**: کاربر می‌تواند «ساعت‌های آرام» تعریف کند (مثلاً ۲۲ تا ۷ صبح)؛ اعلان‌های غیربحرانی در این بازه queue می‌شوند.
- **No Business Logic**: Notification Engine فقط route و deliver می‌کند؛ هیچ تصمیم بیزینسی (مثلاً «آیا این event مهم است؟») اینجا نیست — این تصمیم بر عهده Rule Engine است.
- **Privacy**: در title اعلان، اطلاعات حساس (مثلاً مبلغ دقیق، شماره تماس) قرار نمی‌گیرد؛ فقط در body که داخل اپ دیده می‌شود.
- **Audit**: هر delivery با `provider_response`, `attempts`, `status` در audit log.

---

### ۳.۱۰. موتور ۱۰ — Security Engine

#### مسئولیت
مجوزسنجی (Authorization)، احراز هویت (Authentication) در سطح session policy، **audit logging**، و **policy enforcement**. Security Engine **موتور مرکزی** است که هر موتور دیگر قبل از اجرای یک action از آن مجوز می‌گیرد. این موتور ردیف‌های (Row-Level Security) و فیلد-level (Field-Level) را هم مدیریت می‌کند.

#### ورودی
- **Auth Request**: `{ user_id, session_token }` برای verify session.
- **Permission Check**: `{ user, action, resource, ctx }` (مثلاً `{ user, action:'write', resource:'work_orders', ctx:{ row } }`).
- **Audit Event**: `{ actor, action, resource, resource_id, before, after, outcome, trace_id }`.

#### خروجی
- **Auth Result**: `{ valid: boolean, user, must_change_password, scopes }`.
- **Permission Decision**: `{ allow: boolean, reason: string, filtered_fields?: string[] }`.
- **Audit Record**: در `data_change_audit` و `system_logs`.

#### وابستگی‌ها
- **Metadata Registry**: برای `permission_policy` (تعریف نقش‌ها، permission keys، RLS rules).
- **Event Bus**: برای انتشار `auth.login.v1`, `auth.logout.v1`, `auth.failed_login.v1`, `permission.denied.v1`.
- هیچ وابستگی به موتورهای بیزینسی (مدل دایره‌ای از وابستگی را می‌شکند).

#### چرخه عمر
1. **Session Verify**: هر request با session_token به `verifySession` می‌رود؛ JWT امضا چک می‌شود، `revoked_tokens` چک می‌شود، `must_change_password` چک می‌شود.
2. **Permission Resolve**: برای هر `(user, action, resource)`:
   a. RBAC: role کاربر → permission keys.
   b. Group permissions: گروه‌های کاربر → permission keys.
   c. User overrides: overrideهای فردی.
   d. Row-Level: policy روی `ctx.row` ارزیابی (مثلاً «فقط رکوردهایی که `owner_id = user.id`»).
   e. Field-Level: چه فیلدهایی در خروجی دیده می‌شوند.
3. **Decision**: allow/deny با reason.
4. **Enforce**: موتور فراخوان بر اساس decision عمل می‌کند.
5. **Audit**: هر تصمیم (چه allow چه deny) در `permission_audit` ثبت می‌شود. برای data changes، `before` و `after` در `data_change_audit`.
6. **Event**: `permission.denied.v1` در صورت deny emit می‌شود (Rule Engine ممکن است alert کند).

#### قوانین طراحی
- **Defense in Depth**: Security Engine در سه لایه اعمال می‌شود: (۱) فرانت (UX)، (۲) API (middleware)، (۳) DB (RLS). هر سه باید سازگار باشند. **هیچ لایه‌ای به‌تنهایی کافی نیست** (تصحیح ضعف V1: RLS غیرفعال بود).
- **Deny by Default**: اگر برای `(user, action, resource)` هیچ policy ای وجود ندارد، deny.
- **Permission Keys Namespaced**: `module:resource:action` (مثلاً `maintenance:work_orders:write`, `reports:definitions:publish`).
- **Row-Level Mandatory for Owner-Scoped Tables**: جداول `personal_notes`, `messages`, `notifications`, `user_column_preferences`, `cartable_item_reads` باید RLS per-user داشته باشند (این یک retrofit برای V1 critical issue C3 است).
- **Field-Level Optional**: فیلدهای حساس (مثلاً `cost`، `password_hash`، `phone`) می‌توانند field-level policy داشته باشند.
- **Audit Immutable**: `data_change_audit` و `permission_audit` هرگز UPDATE/DELETE نمی‌شوند؛ فقط INSERT. حتی admin هم نمی‌تواند آنها را پاک کند.
- **Password Policy**: min 10 chars، complexity، history (۵ مورد اخیر)، lockout (۵ تلاش ناموفق → ۱۵ دقیقه)، no default password enforcement در API (نه فقط فرانت).
- **Session Revocation**: logout باید در `revoked_tokens` ثبت شود؛ stateless JWT با deny-list.
- **No Secret in Frontend**: هیچ `VITE_*` کلید محرمانه نباید در bundle باشد (مصرف کلید Gemini از frontend باید به backend proxy مهاجرت کند — این retrofit برای V1 critical issue C2).
- **Rate Limiting**: auth endpoints ۱۰/min per IP، ۵/min per username. Data endpoints ۶۰/min per user.
- **Idempotent Audit**: audit log نباید duplicate داشته باشد (unique constraint روی `(trace_id, action, resource_id)`).

---

## ۴. نقشه وابستگی موتورها (Dependency Matrix)

| موتور ↓ / وابسته به → | Reg | Form | WF | Rule | Bus | Expr | Report | Tmpl | Notif | Sec |
|---|---|---|---|---|---|---|---|---|---|---|
| **Metadata Registry** | – | – | – | – | ✓ | – | – | – | – | ✓ |
| **Dynamic Form** | ✓ | – | – | – | ✓ | ✓ | – | ✓ | – | ✓ |
| **Workflow** | ✓ | – | – | – | ✓ | ✓ | – | ✓ | – | ✓ |
| **Rule** | ✓ | – | – | – | ✓ | ✓ | – | – | – | ✓ |
| **Event Bus** | ✓ | – | – | – | – | – | – | – | – | ✓ |
| **Expression** | – | – | – | – | – | – | – | – | – | ✓ |
| **Report** | ✓ | – | – | – | ✓ | ✓ | – | ✓ | – | ✓ |
| **Template** | ✓ | – | – | – | – | ✓ | – | – | – | ✓ |
| **Notification** | ✓ | – | – | – | ✓ | – | – | ✓ | – | ✓ |
| **Security** | ✓ | – | – | – | ✓ | – | – | – | – | – |

**قانون**: هیچ وابستگی چرخه‌ای (cycle) وجود ندارد. Security به Registry وابسته است اما Registry به Security وابسته است — این یک شبه‌چرخه است که با split کردن Security به (۱) Policy Source (در Registry) و (۲) Policy Engine (مستقل) حل می‌شود.

---

## ۵. Versioning استاندارد (تعمیم‌یافته از V1)

هر جدول metadata باید این چرخه را طی کند:

```
metadata_registry (1) ───< metadata_versions (N)
    │                              │
    │                              │ schema_json (JSON)
    │                              │ schema_snapshot (JSON, frozen)
    │                              │ version (int)
    │                              │ status ('draft' | 'published' | 'archived')
    │                              │ published_at, published_by
    │                              │ previous_version_id
    │
    └──< *_records (N)
              │
              │ payload (JSON)
              │ schema_snapshot (JSON) ← کپی snapshot در زمان ثبت
              │ definition_version_id ← FK to metadata_versions
```

**قوانین Versioning**:
1. **Draft/Publish separation**: کاربر admin روی draft کار می‌کند؛ کاربر نهایی فقط published می‌بیند.
2. **Append-only**: هرگز `UPDATE` روی schema_json مجاز نیست.
3. **Snapshot per record**: هر رکورد در زمان ثبت، یک snapshot از schema می‌گیرد.
4. **Single published pointer**: در هر لحظه فقط یک نسخه `is_published=true`.
5. **Revert = New Version**: برگشت به نسخه قدیمی، یک نسخه جدید با محتوای قدیمی می‌سازد.

---

## ۶. رویدادهای استاندارد (Event Catalog)

همه eventها با namespace و version در Registry ثبت می‌شوند. در ادامه یک starter set:

### 6.1. Authentication & Security
- `auth.login.v1` — payload: `{ user_id, ip, user_agent, success }`
- `auth.logout.v1` — payload: `{ user_id, session_id }`
- `auth.failed_login.v1` — payload: `{ username, ip, reason }`
- `auth.password_changed.v1` — payload: `{ user_id }`
- `auth.lockout.v1` — payload: `{ username, until }`
- `permission.denied.v1` — payload: `{ user_id, action, resource, reason }`

### 6.2. Metadata Lifecycle
- `metadata.draft_saved.v1` — payload: `{ kind, key, version, by }`
- `metadata.published.v1` — payload: `{ kind, key, version, by, previous_version_id }`
- `metadata.archived.v1` — payload: `{ kind, key, version, by }`
- `metadata.reverted.v1` — payload: `{ kind, key, new_version, reverted_from_version, by }`

### 6.3. Form
- `form.submitted.v1` — payload: `{ definition_id, version, record_id, actor }`
- `form.saved.draft.v1` — payload: `{ definition_id, record_id, actor }`
- `form.field.changed.v1` — payload: `{ definition_id, record_id, field_key, before, after, actor }`

### 6.4. Workflow
- `workflow.started.v1` — payload: `{ workflow_id, item_id, module, initiator, tracking_code }`
- `workflow.step_changed.v1` — payload: `{ item_id, from_step, to_step, actor, action_id, assignee }`
- `workflow.finished.v1` — payload: `{ item_id, final_status, duration_ms }`
- `workflow.escalated.v1` — payload: `{ item_id, from_step, to_step, reason }`
- `workflow.reassigned.v1` — payload: `{ item_id, from_assignee, to_assignee, by, reason }`

### 6.5. Rule
- `rule.triggered.v1` — payload: `{ rule_id, rule_version_id, trigger_event, condition_met }`
- `rule.executed.v1` — payload: `{ rule_id, actions_taken[], duration_ms }`
- `rule.circuit_broken.v1` — payload: `{ rule_id, entity_id, reason }`

### 6.6. Notification
- `notification.requested.v1` — payload: `{ recipient, template_id, channel, priority, idempotency_key }`
- `notification.delivered.v1` — payload: `{ notification_id, channel, provider_response }`
- `notification.failed.v1` — payload: `{ notification_id, channel, reason, attempts }`
- `notification.read.v1` — payload: `{ notification_id, user_id }`

### 6.7. Report
- `report.generated.v1` — payload: `{ report_key, version, params, row_count, duration_ms, by }`
- `report.exported.v1` — payload: `{ report_key, format, by }`

### 6.8. System
- `event.dlq.v1` — payload: `{ original_event, reason, attempts }`
- `engine.error.v1` — payload: `{ engine, error, trace_id }`

---

## ۷. امنیت در ۱۰ موتوره (Security Cross-Cutting)

Security Engine در نقطه‌ای از هر موتور فعال است:

| موتور | نقش Security Engine |
|---|---|
| Metadata Registry | مجوز read/write/publish/archive روی هر kind |
| Dynamic Form | field-level + record-level permission، lookup filter security |
| Workflow | userCanPerformWorkflowAction، reassignment only admin |
| Rule | rule definition only admin، execution با system identity |
| Event Bus | publish authorization (آیا این موتور می‌تواند این event را publish کند؟)، subscriber authorization |
| Expression | variable access control (مثلاً `user.*` فقط در context های خاص) |
| Report | report-level permission + RLS روی جدول منبع + field masking |
| Template | variable allowlist per template type |
| Notification | recipient authorization (فقط admin به ALL)، user preferences |
| Security (self) | self-audit، session policy، rate limit policy |

**اصول کلیدی**:
- **Layered Enforcement**: فرانت (UX) + API (middleware) + DB (RLS). همه سه لایه باید سازگار باشند.
- **Deny by Default**:(policy miss = deny).
- **Audit Everything**: مخصوصاً denies.
- **Secrets in Backend**: هیچ کلید محرمانه‌ای در frontend bundle نیست.

---

## ۸. عملکرد (Performance) در معماری ۱۰ موتوره

| موتور | SLA | توضیح |
|---|---|---|
| Metadata Registry | < ۵۰ms (cached), < ۲۰۰ms (cold) | cache با invalidation روی `metadata.published.v1` |
| Dynamic Form (render ۵۰ فیلد) | < ۱۰۰ms | virtualization برای repeatable |
| Dynamic Form (validate ۱۰۰ فیلد) | < ۵۰ms | pure function، memoization |
| Workflow (route resolve) | < ۱۰ms | in-memory |
| Workflow (state transition) | < ۲۰۰ms | شامل DB write + audit + event publish (async) |
| Rule (eval ۱۰۰ rule برای یک trigger) | < ۵۰ms | با cache |
| Event Bus (publish) | < ۵ms | in-process; async DLQ |
| Expression (eval ساده) | < ۱ms | |
| Report (۱۰K rows) | < ۵s | شامل query + render |
| Template (render ۱KB) | < ۲ms | |
| Notification (dispatch) | < ۱۰۰ms (in-app), < ۵s (email/SMS async) | async با queue |
| Security (permission check) | < ۵ms (cached), < ۵۰ms (cold) | cache با invalidate روی policy change |

---

## ۹. مهاجرت از V1 به V2 (Migration Roadmap)

این مانیفست یک هدف نهایی است؛ مهاجرت به‌صورت incremental انجام می‌شود. هر قدم باید با تست‌های regression همراه باشد.

### فاز A (Quick Wins)
1. **Expression Engine consolidation**: حذف `fieldConditions.evaluateCondition` و `workflowEngine.evaluateCondition`، مهاجرت به یک `evaluateTemplateExpression` واحد.
2. **Workflow → Notification decoupling**: حذف `sendWorkflowNotifications` مستقیم، مهاجرت به Event Bus + Notification Engine subscribe.
3. **Security: RLS per-user فعال**: drop policy `newray_app_all` روی جداول owner-scoped (پوشش از C3 V1).

### فاز B (Foundation)
4. **Metadata Registry**: ایجاد جداول `metadata_registry` و `metadata_versions`، مهاجرت `report_definition_versions` و `workflow_definition_versions` به آن.
5. **Event Bus**: پیاده‌سازی EventEmitter + `event_log` persistent.
6. **Rule Engine MVP**: یک موتور minimal با trigger `form.submitted.v1` و action `send_notification`.

### فاز C (Hardening)
7. **Security Engine enhancement**: field-level permissions، session revoke جدول.
8. **Notification Engine multi-channel**: اضافه‌کردن email و SMS provider (با Template Engine).
9. **Report Engine refactor**: Query Builder با allowlist، حذف SQL هاردکد.

### فاز D (Optimization)
10. **Template Engine** به‌عنوان موتور مستقل (از `reportTemplates` جدا شدن).
11. **Cache Layer**: Redis برای Registry، Security، Report.
12. **Observability**: trace_id در همه eventها، dashboard برای `system_logs`.

---

## ۱۰. چک‌لیست سازگاری با V2

قبل از merge هر PR، این چک‌لیست باید تأیید شود:

- [ ] آیا قابلیت جدید از طریق metadata قابل پیکربندی است؟ (نه hardcoded)
- [ ] آیا هیچ `eval`/`Function`/`vm` جدید اضافه نشده؟
- [ ] آیا expressionها از Expression Engine واحد استفاده می‌کنند؟
- [ ] آیا side-effectها از طریق Event Bus می‌گذرند (نه مستقیم)؟
- [ ] آیا هر publish event یک `trace_id` دارد؟
- [ ] آیا audit log برای state changes ثبت شده؟
- [ ] آیا Security Engine در API middleware (نه فقط فرانت) مجوز را چک می‌کند؟
- [ ] آیا schema snapshot در زمان ثبت رکورد ذخیره می‌شود؟
- [ ] آیا notification از Template Engine استفاده می‌کند (نه string concat)؟
- [ ] آیا SQL از parameterized query + allowlist استفاده می‌کند؟
- [ ] آیا هیچ کلید محرمانه‌ای در frontend bundle نیست؟
- [ ] آیا idempotency_key برای side-effectها پیاده شده؟

---

## ۱۱. مراجع

- `docs/ARCHITECTURE_MANIFESTO.md` — V1 (historical)
- `docs/PHASE0_AUDIT.md` — ممیزی کامل سیستم
- `docs/ERD.md` — نمودار ارتباط موجودیت‌ها
- `docs/AUDIT_REPORT.md` — گزارش ممیزی تخصصی
- `docs/TEST_PLAN.md` — برنامه تست ماژول‌ها (هم‌زمان با V2 تدوین شده)
- `services/workflowEngine.ts` — پیاده‌سازی فعلی Workflow
- `services/notifications.ts` — پیاده‌سازی فعلی Notification
- `services/reportTemplates.ts` — پیاده‌سازی فعلی Template/Expression
- `utils/fieldConditions.ts` — پیاده‌سازی فعلی Expression (مقرر به حذف در فاز A)
- `scripts/server/middleware/auth.mjs` — middleware احراز هویت
- `scripts/server/middleware/access-control.mjs` — middleware مجوز

---

## ۱۲. اصل نهایی V2

> هدف V2، تبدیل NewRay از یک **اپلیکیشن CMMS** به یک **پلتفرم Enterprise مبتنی بر ۱۰ موتور** است که در آن هر رفتار قابل پیکربندی است، هر تغییری audit می‌شود، هر موتوری مستقل است، و هر ارتباطی از طریق Event Bus می‌گذرد.
>
> **بزرگ‌ترین ریسک در V2، باگ نیست — رفتن به حالت "Big Ball of Mud" است که موتورها به‌جای ارتباط لست (loose)، به‌صورت tight couple شوند.**
>
> هر PR که این اصل را نقض کند باید رد شود، حتی اگر از نظر بیزینسی درست باشد.

---

**پایان مانیفست V2**
