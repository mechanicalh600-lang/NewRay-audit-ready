/**
 * سرور HTTP اصلی — entry point
 * این فایل فقط HTTP server + routing است.
 * تمام منطق در handlers/ و middleware/ است.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

import { sessionConfig } from './lib/session-token.mjs';
import { createRateLimitStore } from './lib/rate-limit-store.mjs';
import { mergeExtraTablesFromEnv, ALLOWED_TABLES, ADMIN_WRITE_TABLES, PUBLIC_READ_TABLES, ADMIN_ONLY_RPC } from './lib/allowed-tables.mjs';
import { queryWithSession } from './lib/db-session.mjs';
import { shouldCacheTableGet, cacheKey, getCached, setCached, invalidateTable } from './lib/query-cache.mjs';
import { migratePlainPasswords } from './lib/password-auth.mjs';

import { corsMiddleware, rateLimitMiddleware } from './middleware/cors.mjs';
import { authMiddleware } from './middleware/auth.mjs';
import { errorMiddleware } from './middleware/error.mjs';
import { assertTableAccess, assertRpcAccess } from './middleware/access-control.mjs';

import { handleAuthMe, handleAuthPreferences, handleAuthLogin, handleAuthChangePassword, handleAuthLogout } from './handlers/auth.mjs';
import { handleTableGet, handleTablePost, handleTablePatch, handleTableDelete } from './handlers/tables.mjs';
import { handleRpc } from './handlers/rpc.mjs';
import { handleStorageUpload, handleStoragePublic } from './handlers/storage.mjs';
import { json, readBody, getClientIp } from './utils/http.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const STORAGE_DIR = path.join(ROOT, 'local-storage');

// ===== بارگذاری .env.local =====
function loadEnvLocal() {
  const envPath = path.join(ROOT, '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i <= 0) continue;
    const key = trimmed.slice(0, i).trim();
    let val = trimmed.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();
mergeExtraTablesFromEnv();

for (const t of ['permission_definitions', 'group_permissions', 'user_permission_overrides']) {
  ALLOWED_TABLES.add(t);
  ADMIN_WRITE_TABLES.add(t);
}

const SESSION = sessionConfig();
const PORT = Number(process.env.LOCAL_API_PORT || 3000);

const DB = {
  host: process.env.POSTGRES_HOST || '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT || 5432),
  database: process.env.POSTGRES_DB || 'newray',
  user: process.env.API_POSTGRES_USER || process.env.POSTGRES_USER || 'postgres',
  password: process.env.API_POSTGRES_PASSWORD || process.env.POSTGRES_APP_PASSWORD || process.env.POSTGRES_PASSWORD || '',
};

if (!DB.password) {
  console.error('POSTGRES_PASSWORD is required (set in env or .env.local)');
  process.exit(1);
}

const pool = new pg.Pool({
  ...DB,
  max: Number(process.env.API_POOL_MAX || 40),
  idleTimeoutMillis: Number(process.env.API_POOL_IDLE_MS || 30_000),
  connectionTimeoutMillis: Number(process.env.API_POOL_CONNECT_MS || 10_000),
  allowExitOnIdle: false,
});

const CORS_ORIGIN = (process.env.LOCAL_API_CORS_ORIGIN || process.env.VITE_APP_ORIGIN || '*').trim();
const MAX_BODY_BYTES = Number(process.env.LOCAL_API_MAX_BODY_MB || 15) * 1024 * 1024;
const MAX_API_LIMIT = Math.min(Math.max(Number(process.env.LOCAL_API_MAX_LIMIT || 1000), 1), 5000);

const API_KEY = (process.env.LOCAL_API_KEY || process.env.VITE_API_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
const AUTH_ENABLED = API_KEY.length > 0;

const RATE_WINDOW_MS = Number(process.env.LOCAL_API_RATE_WINDOW_MS || 60000);
const RATE_MAX = Number(process.env.LOCAL_API_RATE_MAX || 2000);
const AUTH_RATE_MAX = Number(process.env.LOCAL_API_AUTH_RATE_MAX || 60);
const rateStore = createRateLimitStore();
const ALLOWED_STORAGE_BUCKETS = new Set(
  (process.env.LOCAL_API_STORAGE_BUCKETS || 'avatars,inspection-media,documents,attachments,org-logos').split(',').map((s) => s.trim()).filter(Boolean)
);

setInterval(() => rateStore.sweep(RATE_WINDOW_MS), RATE_WINDOW_MS).unref?.();

// ===== Cache‌ها =====
let fkMap = new Map();
const jsonColumnCache = new Map();
const columnTypeCache = new Map();

async function loadForeignKeys() {
  const { rows } = await pool.query(`
    SELECT
      tc.table_name AS source_table,
      kcu.column_name AS source_column,
      ccu.table_name AS target_table,
      ccu.column_name AS target_column
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
  `);
  fkMap = new Map();
  for (const r of rows) {
    fkMap.set(`${r.source_table}->${r.target_table}`, r);
    fkMap.set(`${r.target_table}<-${r.source_table}`, r);
  }

  // preload column types
  try {
    const { rows: colRows } = await pool.query(
      `SELECT table_name, column_name, data_type, udt_name, column_default, is_nullable
       FROM information_schema.columns
       WHERE table_schema = 'public'`
    );
    for (const r of colRows) {
      if (!columnTypeCache.has(r.table_name)) {
        columnTypeCache.set(r.table_name, new Map());
      }
      columnTypeCache.get(r.table_name).set(r.column_name, {
        data_type: r.data_type,
        udt_name: r.udt_name,
        column_default: r.column_default,
        is_nullable: r.is_nullable,
      });
    }
  } catch (e) {
    console.warn('Column type preload failed:', e.message);
  }
}

async function getTableColumnTypes(table) {
  if (columnTypeCache.has(table)) return columnTypeCache.get(table);
  const { rows } = await pool.query(
    `SELECT column_name, data_type, udt_name, column_default, is_nullable
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1`,
    [table]
  );
  const map = new Map();
  for (const r of rows) {
    map.set(r.column_name, { data_type: r.data_type, udt_name: r.udt_name, column_default: r.column_default, is_nullable: r.is_nullable });
  }
  columnTypeCache.set(table, map);
  return map;
}

// ===== Context مشترک =====
function buildContext() {
  return {
    pool, fkMap, jsonColumnCache, columnTypeCache, MAX_API_LIMIT,
    corsOrigin: CORS_ORIGIN,
    STORAGE_DIR, ALLOWED_STORAGE_BUCKETS, SESSION,
    rateStore, RATE_WINDOW_MS, RATE_MAX, AUTH_RATE_MAX,
    AUTH_ENABLED, API_KEY,
  };
}

// ===== HTTP Server =====
const server = http.createServer(async (req, res) => {
  try {
    // CORS preflight
    const ctx = buildContext();
    if (corsMiddleware(req, res, ctx)) return;

    const url = new URL(req.url || '/', `http://${req.headers.host}`);
    const pathname = decodeURIComponent(url.pathname);

    const isPublicStorage = pathname.startsWith('/storage/v1/object/public/');
    const isHealth = pathname === '/' || pathname === '/health';
    const isAuthRoute = pathname.startsWith('/auth/v1/');

    // Rate limit
    const rlCtx = { ...ctx, isAuthRoute, session: null };
    const rl = await rateLimitMiddleware(req, rlCtx);
    if (rl.blocked) {
      return json(res, rl.response.status, { message: rl.response.message }, { 'Retry-After': String(rl.response.retryAfter || 60) }, CORS_ORIGIN);
    }

    // Auth
    const authCtx = { ...ctx, isPublicStorage, isHealth, isAuthRoute, pathname };
    const auth = authMiddleware(req, res, authCtx);
    if (auth.blocked) {
      return json(res, auth.response.status, { message: auth.response.message }, {}, CORS_ORIGIN);
    }
    const session = auth.session;

    // ===== Routing =====

    // Storage public
    if (isPublicStorage) {
      const rest = pathname.slice('/storage/v1/object/public/'.length);
      const slash = rest.indexOf('/');
      const bucket = rest.slice(0, slash);
      const objectPath = rest.slice(slash + 1);
      return handleStoragePublic(bucket, objectPath, res, ctx);
    }

    // Storage upload
    if (req.method === 'POST' && pathname.startsWith('/storage/v1/object/')) {
      const rest = pathname.slice('/storage/v1/object/'.length);
      const slash = rest.indexOf('/');
      const bucket = rest.slice(0, slash);
      const objectPath = rest.slice(slash + 1);
      return await handleStorageUpload(bucket, objectPath, req, res, session, ctx);
    }

    // RPC
    if (pathname.startsWith('/rest/v1/rpc/') && req.method === 'POST') {
      const name = pathname.slice('/rest/v1/rpc/'.length);
      const body = JSON.parse((await readBody(req, MAX_BODY_BYTES)).toString('utf8') || '{}');
      const access = assertRpcAccess(name, session, SESSION);
      if (!access.ok) return json(res, access.status, { message: access.message }, {}, CORS_ORIGIN);
      const ALLOWED_RPC = new Set([
        'list_public_tables', 'list_table_columns', 'list_foreign_keys', 'exec_read_only_query',
        'get_report_matrix_cell_value', 'get_next_tracking_code', 'get_next_tracking_code_safe',
        'get_next_report_tracking_code', 'get_next_shift_code_from_prefix', 'get_parts_stats',
        'get_dashboard_stats', 'login_app_user', 'change_app_user_password',
        'get_inspections_details_by_ids', 'get_inspections_overview_v2', 'refresh_dashboard_stats_mv',
        'list_slow_queries', 'get_effective_permissions',
        'publish_report_definition_version', 'publish_process_form_version',
        'save_report_with_snapshot', 'get_published_report_schema', 'get_published_form_schema',
        'create_notification', 'get_unread_notification_count', 'mark_notification_read', 'mark_all_notifications_read',
        'get_maintenance_kpis', 'get_cost_by_equipment', 'get_monthly_kpi_trend',
        'generate_pm_work_orders', 'get_overdue_pm_plans',
        'check_password_policy', 'check_password_history', 'record_login_attempt',
        'is_account_locked', 'save_password_with_history',
      ]);
      if (!ALLOWED_RPC.has(name)) {
        return json(res, 403, { message: `RPC '${name}' مجاز نیست` }, {}, CORS_ORIGIN);
      }
      return await handleRpc(name, body, res, session, ctx);
    }

    // Auth routes
    if (isAuthRoute) {
      if (pathname === '/auth/v1/me' && (req.method === 'GET' || req.method === 'POST')) {
        return await handleAuthMe(req, res, pool, SESSION, CORS_ORIGIN);
      }
      if (pathname === '/auth/v1/preferences' && req.method === 'PATCH') {
        const body = JSON.parse((await readBody(req, MAX_BODY_BYTES)).toString('utf8') || '{}');
        return await handleAuthPreferences(body, res, session, pool, CORS_ORIGIN);
      }
      if (req.method === 'POST') {
        const action = pathname.slice('/auth/v1/'.length);
        const body = JSON.parse((await readBody(req, MAX_BODY_BYTES)).toString('utf8') || '{}');
        if (action === 'login') {
          const loginBody = { ...body, _ip: getClientIp(req) };
          return await handleAuthLogin(loginBody, res, pool, SESSION, CORS_ORIGIN);
        }
        if (action === 'change-password') return await handleAuthChangePassword(body, res, req, session, pool, SESSION, CORS_ORIGIN);
        if (action === 'logout') return await handleAuthLogout(req, res, CORS_ORIGIN);
        return json(res, 404, { message: 'Not found' }, {}, CORS_ORIGIN);
      }
    }

    // Table CRUD
    const m = pathname.match(/^\/rest\/v1\/([a-zA-Z0-9_]+)$/);
    if (m) {
      const table = m[1];
      const access = assertTableAccess(table, req.method, session, SESSION);
      if (!access.ok) return json(res, access.status, { message: access.message }, {}, CORS_ORIGIN);

      const query = {};
      for (const key of url.searchParams.keys()) {
        const all = url.searchParams.getAll(key);
        query[key] = all.length > 1 ? all : all[0];
      }

      if (req.method === 'GET' || req.method === 'HEAD') {
        if (!columnTypeCache.has(table)) await getTableColumnTypes(table);
        return await handleTableGet(table, query, req, res, session, ctx);
      }
      if (req.method === 'POST') {
        const body = JSON.parse((await readBody(req, MAX_BODY_BYTES)).toString('utf8') || '{}');
        return await handleTablePost(table, query, body, req, res, session, ctx);
      }
      if (req.method === 'PATCH') {
        const body = JSON.parse((await readBody(req, MAX_BODY_BYTES)).toString('utf8') || '{}');
        return await handleTablePatch(table, query, body, req, res, session, ctx);
      }
      if (req.method === 'DELETE') return await handleTableDelete(table, query, res, session, ctx);
    }

    // Health
    if (isHealth) {
      return json(res, 200, { ok: true }, {}, CORS_ORIGIN);
    }

    json(res, 404, { message: 'Not found' }, {}, CORS_ORIGIN);
  } catch (e) {
    errorMiddleware(e, res, CORS_ORIGIN);
  }
});

// ===== Startup =====
await loadForeignKeys();

// Password migration — فقط اگر ستون password هنوز وجود داشته باشد
try {
  const { rows } = await pool.query(`
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'app_users' AND column_name = 'password'
    LIMIT 1
  `);
  if (rows.length > 0) {
    const migrated = await migratePlainPasswords(pool);
    if (migrated > 0) {
      console.log(`Password security: migrated ${migrated} plain password(s) to bcrypt.`);
    }
  }
  // اگر ستون password وجود ندارد، یعنی مهاجرت قبلاً کامل شده — هیچ کاری لازم نیست
} catch (e) {
  console.warn('Password migration check skipped:', e.message);
}

fs.mkdirSync(STORAGE_DIR, { recursive: true });
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Local API ready at http://127.0.0.1:${PORT}`);
  console.log(`Database: ${DB.database}@${DB.host}:${DB.port}`);
  console.log(`Storage: ${STORAGE_DIR}`);
  console.log('Auth: POST /auth/v1/login, POST /auth/v1/change-password, GET /auth/v1/me');
  console.log(`API key gate: ${AUTH_ENABLED ? 'ENABLED' : 'DISABLED (set LOCAL_API_KEY/VITE_API_KEY to enable)'}`);
  console.log(`Session JWT: ${SESSION.enabled ? 'ENABLED' : 'DISABLED (set LOCAL_API_JWT_SECRET ≥16 chars)'}`);
  console.log(`Require session: ${SESSION.requireSession ? 'YES' : 'NO'}`);
  console.log(`DB user: ${DB.user} (production: use newray_app — see supabase_migration_least_privilege_role.sql)`);
  console.log(`Allowed tables: ${ALLOWED_TABLES.size}`);
  console.log(`Rate limit: ${RATE_MAX}/${RATE_WINDOW_MS}ms data, ${AUTH_RATE_MAX}/${RATE_WINDOW_MS}ms auth`);
  if (DB.user === 'postgres') {
    console.warn('SECURITY: API connected as postgres (superuser). Set POSTGRES_USER=newray_app for least privilege.');
  }
});

export { server };
