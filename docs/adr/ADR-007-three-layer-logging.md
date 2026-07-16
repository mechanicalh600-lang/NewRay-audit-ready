# ADR-007: سه لایه Logging جدا

**Status:** Accepted
**Date:** RC4

## Context

CTO گفت: «هنوز Logger نیست. Event Log هم نیست. Audit Log هم نیست. Business Log هم نیست. من سه لایه Logging می‌خواهم: System Log، Audit Log، Business Log. این سه تا کاملاً متفاوت هستند.»

## Decision

ساخت `lib/logging/` با سه لایه **کاملاً جدا**:

| لایه | مخاطب | محتوا | Retention | جدول DB |
|---|---|---|---|---|
| SystemLog | DevOps/Developer | خطاهای فنی، performance، debug | ۷ روز | `system_logs` |
| AuditLog | Compliance/Security | چه کسی، چه کاری، کِی، روی کدام entity | ۷ سال | `audit_logs` |
| BusinessLog | Business Analyst/Manager | domain events، KPI impact | ۱ سال | `business_logs` |

## Reasons

### چرا سه لایه جدا؟
1. **Retention متفاوت:** System پس از ۷ روز پاک می‌شود (حجم)، Audit ۷ سال (الزام قانونی)، Business ۱ سال.
2. **Access control متفاوت:** System برای dev، Audit برای security team، Business برای manager.
3. **Format متفاوت:** System JSON فنی، Audit who/what/when، Business domain event.
4. **Query متفاوت:** Dev برای debug، Security برای compliance، Business برای dashboard.

### چرا نه یک لایه با tag؟
چون retention policy و access control باید در سطح جدول باشد، نه در query. اگر همه در یک جدول باشند، یک query اشتباه می‌تواند داده حساس audit را لو بدهد.

## Implementation

```typescript
// هر لایه sink جدا دارد
const systemSink = new InMemoryLogSink();
const auditSink = new DbLogSink('/api/audit-logs');
const businessSink = new DbLogSink('/api/business-logs');

const systemLog = new SystemLog(systemSink);
const auditLog = new AuditLog(auditSink);
const businessLog = new BusinessLog(businessSink);

// استفاده
systemLog.error('DB connection failed', { module: 'pg-pool' });
auditLog.record({
  actorId: 'user-1',
  action: 'UPDATE',
  entityType: 'work_order',
  entityId: 'wo-1',
  before: { status: 'DRAFT' },
  after: { status: 'APPROVED' },
});
businessLog.record({
  eventType: 'work_order.completed',
  aggregateType: 'WorkOrder',
  aggregateId: 'wo-1',
  kpiImpact: [{ metric: 'completed_count', delta: 1 }],
});
```

## RLS Policies

در migration:
```sql
-- System logs: فقط admin بخواند، app بنویسد
CREATE POLICY system_logs_select_admin ON system_logs
  FOR SELECT TO newray_app USING (current_setting('app.is_admin', true) = 'true');

-- Audit logs: فقط security team (در آینده role)
-- Business logs: admin و manager
```

## Consequences

### مثبت:
- جداسازی واضح concerns.
- Retention policy قابل اجرا در سطح table.
- Access control در سطح RLS.

### منفی:
- سه جدول به‌جای یکی (اما هر کدام کوچک‌تر و index بهتر).
- نیاز به سه sink جدا.

## Alternatives Considered

### یک جدول با type field
- **رد شد چون:** retention و access control سخت می‌شود.

### ELK Stack
- **رد شد چون:** overhead برای CMMS. در آینده اگر volume زیاد شد.
