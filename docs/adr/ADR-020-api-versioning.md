# ADR-020: API Versioning Strategy

**Status:** Accepted
**Date:** RC4 Phase 5

## Context

CTO گفت:
> «API Versioning هنوز هیچ اشاره‌ای ندیدم. از همین الان تصمیم بگیرید. URI Versioning؟ Header Versioning؟ Semantic Versioning؟ الان وقتش است. نه وقتی مشتری پیدا کردید.»

## Decision

**URI Versioning با Semantic Versioning برای breaking changes.**

### الگو:
```
/api/v1/work-orders          ← stable
/api/v2/work-orders          ← breaking change (نسخه جدید)
/api/v1.1/work-orders        ← additive change (فیلد جدید)
```

### قوانین:
1. **MAJOR (v1 → v2):** breaking change (حذف فیلد، تغییر نوع، تغییر semantic)
2. **MINOR (v1 → v1.1):** additive (فیلد جدید، endpoint جدید)
3. **PATCH:** bug fix (بدون تغییر API)

## Why URI Versioning?

### مزایا:
1. **صراحت:** URL مشخص می‌کند کدام نسخه.
2. **Cache-friendly:** هر نسخه cache جدا.
3. **Documentation:** Swagger/OpenAPI per version.
4. **Routing ساده:** Next.js / Express routing واضح.

### معایب:
1. URL طولانی‌تر.
2. نسخه‌های متعدد همزمان.

### چرا نه Header Versioning؟
- کش کردن سخت‌تر (header در cache key).
- debugging سخت‌تر (URL کافی نیست).
- مستندات سخت‌تر.

### چرا نه Query Parameter (`?version=2`)؟
- در cache key نیست (مگر اینکه explicit).
- ambiguous با سایر query parameters.

## Implementation

### مسیریابی در API Server
```
/api/v1/work-orders          → handlers/v1/work-orders.mjs
/api/v2/work-orders          → handlers/v2/work-orders.mjs
/api/v1.1/work-orders        → handlers/v1.1/work-orders.mjs
```

### Versioning Policy

| نوع تغییر | Action |
|---|---|
| **Additive** (فیلد جدید در response) | همان نسخه، backward compatible |
| **New endpoint** | همان نسخه |
| **Deprecate field** | علامت‌گذاری deprecated، حذف در MAJOR بعدی |
| **Breaking change** | نسخه جدید (v2)، نگه‌داشتن v1 به مدت ۶ ماه |
| **Bug fix** | همان نسخه |

### Deprecation Policy
- وقتی v2 منتشر شد، v1 به مدت ۶ ماه نگه‌داری می‌شود.
- Header `Deprecation: true` و `Sunset: <date>` در response‌های v1.
- بعد از ۶ ماه، v1 حذف می‌شود.

## Client-Side

### apiClient.ts
```typescript
const API_VERSION = 'v1';

class RayApiClient {
  async getWorkOrders() {
    return this.request(`/api/${API_VERSION}/work-orders`);
  }
}
```

### Internal API (محلی)
API محلی (Supabase-compatible) فعلاً `/rest/v1/` دارد. این حفظ می‌شود (همان Supabase API).
- `/rest/v1/` = Supabase PostgREST API (سازگاری)
- `/api/v1/` = NewRay Custom API (جدید)

## Database Schema

- جداول بدون version prefix: `work_orders` (نه `v1_work_orders`).
- Versioning در API layer، نه DB layer.
- Migration‌ها در DB، همیشه backward compatible.

## Consequences

### مثبت:
- مشتریان فعلی بدون شکسته شدن کار می‌کنند.
- می‌توانیم breaking change با اطمینان منتشر کنیم.
- مستندات per version.

### منفی:
- نگه‌داری چند نسخه همزمان.
- کد duplicate بین نسخه‌ها (mitigation: shared handlers با version-aware serializers).

## Migration Plan

### مرحله ۱ (RC5): Foundation
- همه endpoint‌های جدید با `/api/v1/` prefix.
- apiClient.ts به `/api/v1/` منتقل شود.

### مرحله ۲ (RC6): Documentation
- OpenAPI/Swagger per version.
- Changelog per version.

### مرحله ۳ (RC7+): v2 (اگر لازم شد)
- اگر breaking change لازم شد، v2 منتشر شود.
- v1 به مدت ۶ ماه نگه‌داری.

## Tool Independence (اصل ۱۱)

این استراتژی مبتنی بر:
- **REST API Design Rulebook** (Mark Masse)
- **Stripe API Versioning** (best practice در صنعت)
- **GitHub API** (URI versioning)

طراحی مستقل از ابزار است.

## References

- Constitution اصل ۶ (Migration Rollback — برای API rollback)
- Constitution اصل ۱۱ (Tool Independence)
- Stripe API Versioning
- REST API Design Rulebook
