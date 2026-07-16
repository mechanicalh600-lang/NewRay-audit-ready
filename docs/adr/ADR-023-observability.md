# ADR-023: Observability — Metrics + Tracing + Health Check

**Status:** Accepted (Design — پیاده‌سازی در RC5)
**Date:** RC4 Phase 5

## Context

CTO گفت:
> «Logging ساخته شده. خوب است. اما Enterprise Logging پایان راه نیست. سه چیز دیگر لازم است: Metrics، Tracing، Health Check. مثلاً GET /health، GET /ready، GET /live. اینها بعداً برای Docker، Kubernetes و مانیتورینگ ضروری خواهند شد.»

## Decision

اضافه کردن سه ستون Observability:

### ۱. Metrics (Prometheus-compatible)
### ۲. Tracing (OpenTelemetry)
### ۳. Health Check (Kubernetes-style)

## 1. Metrics

### انواع Metrics:

| Metric | Type | مثال |
|---|---|---|
| `http_requests_total` | Counter | تعداد کل request‌ها |
| `http_request_duration_seconds` | Histogram | latency distribution |
| `work_orders_created_total` | Counter | تعداد WO ایجاد شده |
| `work_orders_in_progress` | Gauge | WO در حال انجام |
| `event_bus_published_total` | Counter | event‌های منتشر شده |
| `event_bus_failed_total` | Counter | event‌های ناموفق |
| `db_connection_pool_active` | Gauge | connection‌های فعال |
| `db_query_duration_seconds` | Histogram | query latency |
| `rule_engine_evaluations_total` | Counter | ارزیابی rule‌ها |
| `rule_engine_evaluation_duration_seconds` | Histogram | rule eval latency |

### Implementation:

```typescript
// lib/metrics/metrics.ts
class MetricsRegistry {
  private counters: Map<string, number> = new Map();
  private gauges: Map<string, number> = new Map();
  private histograms: Map<string, number[]> = new Map();
  
  incrementCounter(name: string, labels?: Record<string, string>, value: number = 1): void {
    const key = this.key(name, labels);
    this.counters.set(key, (this.counters.get(key) || 0) + value);
  }
  
  setGauge(name: string, value: number, labels?: Record<string, string>): void {
    const key = this.key(name, labels);
    this.gauges.set(key, value);
  }
  
  observeHistogram(name: string, value: number, labels?: Record<string, string>): void {
    const key = this.key(name, labels);
    const arr = this.histograms.get(key) || [];
    arr.push(value);
    if (arr.length > 1000) arr.shift(); // keep last 1000
    this.histograms.set(key, arr);
  }
  
  exportPrometheus(): string {
    // Prometheus text format
    let output = '';
    for (const [key, value] of this.counters) {
      output += `# TYPE ${key.split('{')[0]} counter\n${key} ${value}\n`;
    }
    for (const [key, value] of this.gauges) {
      output += `# TYPE ${key.split('{')[0]} gauge\n${key} ${value}\n`;
    }
    // histograms...
    return output;
  }
}

export const metrics = new MetricsRegistry();
```

### Endpoint:
```
GET /metrics → Prometheus text format
```

## 2. Tracing (OpenTelemetry)

### Trace Structure:
```
Trace: abc123
├── Span: HTTP GET /api/v1/work-orders (120ms)
│   ├── Span: db.query work_orders (45ms)
│   ├── Span: rule_engine.evaluate (12ms)
│   └── Span: event_bus.publish work_order.listed (2ms)
```

### Implementation:

```typescript
// lib/tracing/tracer.ts
class Tracer {
  private spans: TraceSpan[] = [];
  
  startSpan(name: string, parentSpanId?: string): TraceSpan {
    const span: TraceSpan = {
      spanId: generateId(),
      traceId: parentSpanId ? this.getTraceId(parentSpanId) : generateId(),
      parentSpanId,
      name,
      startTime: Date.now(),
      attributes: {},
    };
    this.spans.push(span);
    return span;
  }
  
  endSpan(span: TraceSpan, attributes?: Record<string, unknown>): void {
    span.endTime = Date.now();
    span.durationMs = span.endTime - span.startTime;
    if (attributes) span.attributes = { ...span.attributes, ...attributes };
  }
  
  // export به OpenTelemetry format یا Jaeger
  export(): TraceSpan[] {
    return this.spans;
  }
}

export const tracer = new Tracer();
```

### Usage:
```typescript
// در request handler
const span = tracer.startSpan('http.request', { method: 'GET', path: '/api/v1/work-orders' });
try {
  const dbSpan = tracer.startSpan('db.query', span.spanId);
  const result = await db.query('SELECT * FROM work_orders');
  tracer.endSpan(dbSpan, { rows: result.length });
  
  tracer.endSpan(span, { status: 200 });
} catch (e) {
  tracer.endSpan(span, { status: 500, error: e.message });
}
```

## 3. Health Check (Kubernetes-style)

### سه endpoint جدا:

#### `GET /health` — Overall Health
```json
{
  "status": "healthy" | "degraded" | "unhealthy",
  "timestamp": "2024-...",
  "checks": {
    "database": { "status": "healthy", "latency_ms": 12 },
    "event_bus": { "status": "healthy" },
    "metadata_kernel": { "status": "healthy", "active_definitions": 15 },
    "rule_engine": { "status": "healthy", "active_rules": 8 }
  }
}
```

#### `GET /live` — Liveness Probe
- آیا process زنده است؟ (سریع، بدون dependency check)
```json
{ "status": "alive" }
```

#### `GET /ready` — Readiness Probe
- آیا آماده دریافت traffic است؟ (با dependency check)
```json
{
  "status": "ready" | "not_ready",
  "checks": {
    "database": "ready",
    "event_bus": "ready"
  }
}
```

### Kubernetes Usage:
```yaml
livenessProbe:
  httpGet:
    path: /live
    port: 3000
  initialDelaySeconds: 30
  periodSeconds: 10

readinessProbe:
  httpGet:
    path: /ready
    port: 3000
  initialDelaySeconds: 5
  periodSeconds: 5
```

## Runtime Fitness Functions (پاسخ به CTO Phase 5)

CTO گفت Fitness Functions به دو دسته Static و Runtime تقسیم شوند.

### Static Fitness (موجود — scripts/fitness-functions.mjs):
- Cyclomatic Complexity
- File Size
- Dependency Cycle
- Repository Size

### Runtime Fitness (جدید — در RC5):
| Metric | Threshold | Alert |
|---|---|---|
| `http_request_duration_p95` | < 500ms | > 1s: WARNING, > 5s: CRITICAL |
| `db_query_duration_p95` | < 100ms | > 500ms: WARNING |
| `event_bus_lag` | < 100 events | > 1000: WARNING (consumer عقب است) |
| `db_connection_pool_usage` | < 80% | > 90%: WARNING |
| `error_rate` | < 1% | > 5%: CRITICAL |
| `memory_usage` | < 80% | > 90%: WARNING |
| `cpu_usage` | < 70% | > 85%: WARNING |

### Implementation:
```typescript
// scripts/runtime-fitness.mjs (در RC5)
class RuntimeFitnessChecker {
  async check(): Promise<RuntimeFitnessResult> {
    return {
      httpLatencyP95: await metrics.getHistogramP95('http_request_duration_seconds'),
      dbQueryP95: await metrics.getHistogramP95('db_query_duration_seconds'),
      eventBusLag: await this.getEventBusLag(),
      dbPoolUsage: await this.getDbPoolUsage(),
      errorRate: await this.getErrorRate(),
      memoryUsage: process.memoryUsage().heapUsed / process.memoryUsage().heapTotal,
    };
  }
}
```

## Implementation Plan

### مرحله ۱ (RC5-Q1): Metrics
- `lib/metrics/metrics.ts`
- `GET /metrics` endpoint (Prometheus format)
- Integration با HTTP handlers، DB queries، Event Bus

### مرحله ۲ (RC5-Q2): Health Check
- `GET /health`، `GET /live`، `GET /ready`
- Integration با Kubernetes manifests

### مرحله ۳ (RC5-Q2): Tracing
- `lib/tracing/tracer.ts`
- Integration با request handlers
- Export به Jaeger (اختیاری)

### مرحله ۴ (RC6): Runtime Fitness
- `scripts/runtime-fitness.mjs`
- Alerting (Prometheus Alertmanager)

## Consequences

### مثبت:
- Kubernetes-ready.
- Debugging سریع‌تر (tracing).
- Capacity planning (metrics history).
- Proactive alerting.

### منفی:
- Overhead اولیه.
- نیاز به monitoring infrastructure (Prometheus، Jaeger).

## Tool Independence (اصل ۱۱)

این طراحی مبتنی بر:
- **OpenTelemetry** (استاندارد صنعت)
- **Prometheus** (de facto standard برای metrics)
- **Kubernetes** Health Check conventions
- **Google SRE Book** (SLI/SLO)

طراحی مستقل از ابزار است.

## References

- Constitution اصل ۱۱ (Tool Independence)
- OpenTelemetry Specification
- Prometheus Documentation
- Google SRE Book
