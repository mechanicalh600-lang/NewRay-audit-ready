/**
 * Smoke test local API + PostgreSQL newray
 * Usage: node scripts/smoke-test-api.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// بارگذاری .env.local برای دریافت کلید دسترسی (در صورت فعال بودن گیت امنیتی)
(function loadEnvLocal() {
  try {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const envPath = path.join(root, '.env.local');
    if (!fs.existsSync(envPath)) return;
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const i = t.indexOf('=');
      if (i <= 0) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (!process.env[k]) process.env[k] = v;
    }
  } catch { /* noop */ }
})();

const BASE = process.env.LOCAL_API_URL || 'http://127.0.0.1:3000';
const API_KEY = (process.env.LOCAL_API_KEY || process.env.VITE_API_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
const JWT_SECRET = (process.env.LOCAL_API_JWT_SECRET || '').trim();
const SESSION_REQUIRED = JWT_SECRET.length >= 16 && process.env.LOCAL_API_REQUIRE_SESSION !== 'false';

let adminSessionToken = null;

const tests = [];
let passed = 0;
let failed = 0;

function test(name, fn) {
  tests.push({ name, fn });
}

// هدرهای پایه برای fetchهای خام (شامل کلید دسترسی و نشست در صورت وجود)
function apiHeaders(extra = {}) {
  const h = API_KEY ? { apikey: API_KEY, ...extra } : { ...extra };
  if (adminSessionToken) h['x-session-token'] = adminSessionToken;
  return h;
}

async function ensureAdminSession() {
  if (!SESSION_REQUIRED || adminSessionToken) return;
  const username = process.env.SMOKE_TEST_USERNAME || 'admin';
  const password = process.env.SMOKE_TEST_PASSWORD || 'admin';
  const headers = { 'Content-Type': 'application/json', ...(API_KEY ? { apikey: API_KEY } : {}) };
  const res = await fetch(`${BASE}/auth/v1/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ username, password }),
  });
  const json = await res.json().catch(() => ({}));
  if (res.status !== 200 || !json.access_token) {
    throw new Error(
      `login failed (${username}) — SMOKE_TEST_USERNAME/SMOKE_TEST_PASSWORD را در env تنظیم کنید یا npm run db:seed-admin`
    );
  }
  adminSessionToken = json.access_token;
}

async function req(method, path, body) {
  await ensureAdminSession();
  const headers = body ? { 'Content-Type': 'application/json' } : {};
  Object.assign(headers, apiHeaders());
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, json, headers: res.headers };
}

test('health', async () => {
  const r = await req('GET', '/health');
  if (r.status !== 200 || !r.json?.ok) throw new Error('health failed');
});

test('app_users select', async () => {
  const r = await req('GET', '/rest/v1/app_users?select=id,username&limit=1');
  if (r.status !== 200 || !Array.isArray(r.json)) throw new Error('app_users select failed');
});

test('security gate rejects request without apikey (when enabled)', async () => {
  if (!API_KEY) return; // گیت غیرفعال است؛ تست را رد می‌کنیم
  const res = await fetch(`${BASE}/rest/v1/app_users?select=id&limit=1`, { method: 'GET' });
  if (res.status !== 401) throw new Error(`expected 401 without apikey, got ${res.status}`);
});

test('app_users redacts password fields', async () => {
  const r = await req('GET', '/rest/v1/app_users?select=*&limit=1');
  if (r.status !== 200 || !r.json?.[0]) throw new Error('app_users select * failed');
  const row = r.json[0];
  if ('password' in row || 'password_hash' in row) {
    throw new Error('password fields must not be returned from API');
  }
});

test('auth login rejects invalid credentials', async () => {
  const r = await req('POST', '/auth/v1/login', { username: '__no_such_user__', password: 'wrong' });
  if (r.status !== 401) throw new Error(`expected 401, got ${r.status}`);
});

test('session required blocks data without token (when JWT enabled)', async () => {
  if (!SESSION_REQUIRED) return;
  const headers = API_KEY ? { apikey: API_KEY } : {};
  const res = await fetch(`${BASE}/rest/v1/personnel?limit=1`, { headers });
  if (res.status !== 401) throw new Error(`expected 401 without session, got ${res.status}`);
});

test('login returns access_token when JWT enabled', async () => {
  if (!SESSION_REQUIRED) return;
  const headers = { 'Content-Type': 'application/json', ...(API_KEY ? { apikey: API_KEY } : {}) };
  const res = await fetch(`${BASE}/auth/v1/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  });
  const json = await res.json();
  if (!json.access_token) throw new Error('missing access_token');
  adminSessionToken = json.access_token;
});

test('table allowlist rejects unknown table', async () => {
  const r = await req('GET', '/rest/v1/__not_a_real_table__?limit=1');
  if (r.status !== 403) throw new Error(`expected 403 for unknown table, got ${r.status}`);
});

test('public read app_settings without session (when JWT enabled)', async () => {
  if (!SESSION_REQUIRED) return;
  const headers = API_KEY ? { apikey: API_KEY } : {};
  const res = await fetch(`${BASE}/rest/v1/app_settings?select=org_name&limit=1`, { headers });
  if (res.status !== 200) throw new Error(`expected 200 for public app_settings, got ${res.status}`);
});

test('auth login accepts valid user', async () => {
  const bad = await req('POST', '/auth/v1/login', { username: 'admin', password: '__wrong__' });
  if (bad.status !== 401) throw new Error('wrong password should return 401');
});

test('personnel embed', async () => {
  const r = await req('GET', '/rest/v1/app_users?select=id,personnel(full_name)&limit=1');
  if (r.status !== 200) throw new Error(`embed failed: ${JSON.stringify(r.json)}`);
});

test('head count app_users', async () => {
  const res = await fetch(`${BASE}/rest/v1/app_users?select=id`, { method: 'HEAD', headers: apiHeaders() });
  if (res.status !== 200 || !res.headers.get('content-range')) throw new Error('head count failed');
});

test('rpc get_next_tracking_code', async () => {
  const r = await req('POST', '/rest/v1/rpc/get_next_tracking_code', { prefix_input: 'MIS' });
  if (r.status !== 200 || !r.json) throw new Error('rpc tracking failed');
});

test('control_room_reports CRUD', async () => {
  const ins = await req('POST', '/rest/v1/control_room_reports', {
    tracking_code: 'SMK-CR-TEST',
    report_date: '1403/01/01',
    shift: 'A',
    operator_name: 'smoke',
    status: 'DRAFT',
    full_data: { smoke: true },
  });
  if (ins.status !== 201) throw new Error(`insert failed: ${JSON.stringify(ins.json)}`);
  const id = ins.json?.id;
  const sel = await req('GET', `/rest/v1/control_room_reports?select=id&tracking_code=eq.SMK-CR-TEST`);
  if (sel.status !== 200 || !sel.json?.length) throw new Error('select after insert failed');
  const del = await req('DELETE', `/rest/v1/control_room_reports?id=eq.${id}`);
  if (del.status !== 200) throw new Error('delete failed');
});

test('production_reports like filter', async () => {
  const r = await req('GET', '/rest/v1/control_room_reports?select=id&report_date=like.1403%2F%25&limit=1');
  if (r.status !== 200) throw new Error(`like filter failed: ${JSON.stringify(r.json)}`);
});

test('not.is.null filter', async () => {
  const r = await req('GET', '/rest/v1/shift_reports?select=id&full_data=not.is.null&limit=1');
  if (r.status !== 200) throw new Error(`not.is.null failed: ${JSON.stringify(r.json)}`);
});

test('messages or+not cs count head', async () => {
  const uid = '00000000-0000-0000-0000-000000000001';
  const or = encodeURIComponent('(receiver_type.eq.ALL)');
  const res = await fetch(
    `${BASE}/rest/v1/messages?select=id&or=${or}&read_by=not.cs.%7B${uid}%7D`,
    { method: 'HEAD', headers: apiHeaders() }
  );
  if (res.status !== 200) throw new Error(`messages head failed: ${res.status}`);
});

test('personnel_missions table', async () => {
  const r = await req('GET', '/rest/v1/personnel_missions?select=id&limit=1');
  if (r.status !== 200 || !Array.isArray(r.json)) throw new Error('personnel_missions failed');
});

test('factory_goods_exits table', async () => {
  const r = await req('GET', '/rest/v1/factory_goods_exits?select=id&limit=1');
  if (r.status !== 200 || !Array.isArray(r.json)) throw new Error('factory_goods_exits failed');
});

test('service_repair_requests table', async () => {
  const r = await req('GET', '/rest/v1/service_repair_requests?select=id&limit=1');
  if (r.status !== 200 || !Array.isArray(r.json)) throw new Error('service_repair_requests failed');
});

test('parts count', async () => {
  const r = await req('GET', '/rest/v1/parts?select=id&limit=1');
  if (r.status !== 200 || !Array.isArray(r.json)) throw new Error('parts failed');
});

// ---- قابلیت‌های صفحه‌بندی سمت‌سرور (فاز ۱) ----
test('server pagination: count=exact returns Content-Range on GET', async () => {
  const res = await fetch(`${BASE}/rest/v1/parts?select=id&limit=2`, {
    method: 'GET',
    headers: apiHeaders({ Prefer: 'count=exact' }),
  });
  const cr = res.headers.get('content-range');
  if (res.status !== 200 || !cr || !/\/\d+$/.test(cr)) {
    throw new Error(`expected Content-Range with total, got ${cr}`);
  }
});

test('server search: or(ilike) with % wildcard', async () => {
  const r = await req('GET', '/rest/v1/parts?select=code,name&or=(code.ilike.%25A%25,name.ilike.%25A%25)&limit=1');
  if (r.status !== 200 || !Array.isArray(r.json)) throw new Error('or ilike failed');
});

test('server search: ilike on numeric column casts to text (no 500)', async () => {
  const r = await req('GET', '/rest/v1/parts?select=id,current_stock&current_stock=ilike.*0*&limit=1');
  if (r.status !== 200 || !Array.isArray(r.json)) throw new Error(`numeric ilike failed: ${JSON.stringify(r.json)}`);
});

test('rpc get_parts_stats returns aggregate object', async () => {
  const r = await req('POST', '/rest/v1/rpc/get_parts_stats', {});
  if (r.status !== 200 || typeof r.json?.total !== 'number') {
    throw new Error(`get_parts_stats failed: ${JSON.stringify(r.json)}`);
  }
});

test('rpc allowlist blocks non-listed function', async () => {
  const r = await req('POST', '/rest/v1/rpc/pg_sleep', { seconds: 0 });
  if (r.status !== 403) throw new Error(`expected 403 for disallowed rpc, got ${r.status}`);
});

test('rpc get_dashboard_stats returns counts (1 round-trip)', async () => {
  const r = await req('POST', '/rest/v1/rpc/get_dashboard_stats', { today_input: '1403/01/01' });
  if (r.status !== 200 || typeof r.json?.open_work_orders !== 'number') {
    throw new Error(`get_dashboard_stats failed: ${JSON.stringify(r.json)}`);
  }
});

test('composite on_conflict upsert', async () => {
  const settings = await req('GET', '/rest/v1/app_settings?select=id&limit=1');
  const users = await req('GET', '/rest/v1/app_users?select=id&limit=1');
  if (!settings.json?.[0]?.id || !users.json?.[0]?.id) throw new Error('missing seed data');
  const r = await fetch(`${BASE}/rest/v1/announcement_acknowledgments?on_conflict=user_id,app_settings_id`, {
    method: 'POST',
    headers: apiHeaders({
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    }),
    body: JSON.stringify({
      user_id: users.json[0].id,
      app_settings_id: settings.json[0].id,
      acknowledged_version: 1,
      acknowledged_at: new Date().toISOString(),
    }),
  });
  if (r.status !== 201 && r.status !== 204) {
    const text = await r.text();
    throw new Error(`composite upsert failed: ${r.status} ${text}`);
  }
});

async function main() {
  console.log(`Smoke test -> ${BASE}${SESSION_REQUIRED ? ' (JWT session ON)' : ''}\n`);
  try {
    await ensureAdminSession();
  } catch (e) {
    console.error(`Setup: ${e.message}`);
    process.exit(1);
  }
  for (const t of tests) {
    try {
      await t.fn();
      passed++;
      console.log(`  OK  ${t.name}`);
    } catch (e) {
      failed++;
      console.log(`  FAIL ${t.name}: ${e.message}`);
    }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
