/**
 * Health Check Handler — Kubernetes-style endpoints
 *
 * سه endpoint جدا (پاسخ به پیشنهاد CTO):
 *   GET /health — Overall health (با dependency check)
 *   GET /live   — Liveness probe (سریع، بدون dependency)
 *   GET /ready  — Readiness probe (با dependency check)
 *
 * Reference: ADR-023 (Observability)
 */

import { pool } from '../lib/pg-pool.mjs';

/**
 * GET /live — آیا process زنده است؟
 * سریع، بدون dependency check. Kubernetes livenessProbe.
 */
export function handleLive(req, res) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    status: 'alive',
    timestamp: new Date().toISOString(),
    uptime_seconds: Math.round(process.uptime()),
    pid: process.pid,
  }));
}

/**
 * GET /ready — آیا آماده دریافت traffic است؟
 * با dependency check. Kubernetes readinessProbe.
 */
export async function handleReady(req, res) {
  const checks = {};
  let allReady = true;

  // Database check
  try {
    const start = Date.now();
    await pool.query('SELECT 1');
    checks.database = {
      status: 'ready',
      latency_ms: Date.now() - start,
    };
  } catch (e) {
    checks.database = { status: 'not_ready', error: e.message };
    allReady = false;
  }

  // Event Bus check (in-memory — همیشه ready)
  checks.event_bus = { status: 'ready' };

  // Metadata Kernel check (in-memory — همیشه ready)
  checks.metadata_kernel = { status: 'ready' };

  const status = allReady ? 'ready' : 'not_ready';
  const statusCode = allReady ? 200 : 503;

  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    status,
    timestamp: new Date().toISOString(),
    checks,
  }));
}

/**
 * GET /health — Overall health با جزئیات
 */
export async function handleHealth(req, res) {
  const checks = {};
  let overallStatus = 'healthy';

  // Database
  try {
    const start = Date.now();
    await pool.query('SELECT 1');
    checks.database = {
      status: 'healthy',
      latency_ms: Date.now() - start,
    };
  } catch (e) {
    checks.database = { status: 'unhealthy', error: e.message };
    overallStatus = 'unhealthy';
  }

  // Event Bus
  checks.event_bus = { status: 'healthy' };

  // Metadata Kernel
  checks.metadata_kernel = { status: 'healthy' };

  // Memory
  const memUsage = process.memoryUsage();
  checks.memory = {
    status: 'healthy',
    heap_used_mb: Math.round(memUsage.heapUsed / 1024 / 1024),
    heap_total_mb: Math.round(memUsage.heapTotal / 1024 / 1024),
    usage_percent: Math.round((memUsage.heapUsed / memUsage.heapTotal) * 100),
  };
  if (checks.memory.usage_percent > 85) {
    checks.memory.status = 'warning';
    if (overallStatus === 'healthy') overallStatus = 'degraded';
  }

  // Process info
  checks.process = {
    status: 'healthy',
    uptime_seconds: Math.round(process.uptime()),
    pid: process.pid,
    node_version: process.version,
  };

  const statusCode = overallStatus === 'unhealthy' ? 503 : 200;

  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    status: overallStatus,
    timestamp: new Date().toISOString(),
    version: '3.0.0-rc4',
    checks,
  }));
}

/**
 * GET /metrics — Prometheus format (placeholder برای RC5)
 */
export function handleMetrics(req, res) {
  const memUsage = process.memoryUsage();
  const uptime = process.uptime();

  const output = [
    '# HELP process_uptime_seconds Process uptime',
    '# TYPE process_uptime_seconds gauge',
    `process_uptime_seconds ${uptime}`,
    '',
    '# HELP process_heap_used_bytes Heap memory used',
    '# TYPE process_heap_used_bytes gauge',
    `process_heap_used_bytes ${memUsage.heapUsed}`,
    '',
    '# HELP process_heap_total_bytes Heap memory total',
    '# TYPE process_heap_total_bytes gauge',
    `process_heap_total_bytes ${memUsage.heapTotal}`,
    '',
    '# HELP newray_http_requests_total Total HTTP requests',
    '# TYPE newray_http_requests_total counter',
    `newray_http_requests_total 0`,
    '',
    '# HELP newray_work_orders_created_total Total work orders created',
    '# TYPE newray_work_orders_created_total counter',
    `newray_work_orders_created_total 0`,
  ].join('\n');

  res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4' });
  res.end(output);
}
