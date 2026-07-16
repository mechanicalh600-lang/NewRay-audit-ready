/**
 * ابزار دیباگ دیتابیس NewRay — برای agent و توسعه محلی
 *
 *   node scripts/db-debug.mjs ping
 *   node scripts/db-debug.mjs tables [--exact]
 *   node scripts/db-debug.mjs describe equipment
 *   node scripts/db-debug.mjs count [table]
 *   node scripts/db-debug.mjs sample equipment 5
 *   node scripts/db-debug.mjs rls equipment
 *   node scripts/db-debug.mjs query "SELECT id, name FROM equipment LIMIT 3"
 *   node scripts/db-debug.mjs query --file ./tmp.sql
 *   node scripts/db-debug.mjs as-user <userId> ADMIN "SELECT * FROM app_users LIMIT 5"
 *   node scripts/db-debug.mjs exec --write "UPDATE ..."
 *
 * نقش پیش‌فرض: postgres (دسترسی کامل). --app برای شبیه‌سازی newray_app + RLS.
 */
import fs from 'fs';
import path from 'path';
import { loadEnvLocal, getProjectRoot } from './lib/load-env.mjs';
import { createPool } from './lib/pg-pool.mjs';
import { queryWithSession } from './lib/db-session.mjs';

const { envPath, loaded } = loadEnvLocal();
const args = process.argv.slice(2);
const cmd = args[0];

const WRITE_PREFIX = /^\s*(INSERT|UPDATE|DELETE|TRUNCATE|DROP|ALTER|CREATE|GRANT|REVOKE|COPY)\b/i;

function usage() {
  console.log(`NewRay DB debug — ${loaded ? envPath : '⚠ .env.local not found'}

Commands:
  ping                     اتصال و نسخه PostgreSQL
  tables [--exact]         لیست جداول (+ تعداد ردیف)
  describe <table>         ستون‌ها و کلیدها
  count [table]            تعداد ردیف (همه یا یک جدول)
  sample <table> [n]       n ردیف نمونه (پیش‌فرض 5)
  rls [table]              سیاست‌های RLS
  query "<sql>"            SELECT (read-only)
  query --file path        اجرای فایل SQL (read-only مگر --write)
  as-user <id> <role> "<sql>"   کوئری با context RLS
  exec --write "<sql>"     INSERT/UPDATE/DELETE (نیاز به --write)

Flags:
  --app                    اتصال با نقش newray_app
  --write                  اجازهٔ کوئری‌های تغییردهنده
  --json                   خروجی JSON
`);
}

function parseFlags(argv) {
  const flags = { app: false, write: false, json: false, exact: false, file: null };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--app') flags.app = true;
    else if (a === '--write') flags.write = true;
    else if (a === '--json') flags.json = true;
    else if (a === '--exact') flags.exact = true;
    else if (a === '--file') flags.file = argv[++i];
    else rest.push(a);
  }
  return { flags, rest };
}

function assertSafeSql(sql, writeAllowed) {
  if (!sql?.trim()) throw new Error('SQL خالی است');
  if (!writeAllowed && WRITE_PREFIX.test(sql)) {
    throw new Error('کوئری تغییردهنده — از exec --write یا query --write استفاده کنید');
  }
}

function printRows(rows, asJson) {
  if (asJson) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  if (!rows.length) {
    console.log('(no rows)');
    return;
  }
  console.table(rows);
}

async function main() {
  if (!cmd || cmd === 'help' || cmd === '-h' || cmd === '--help') {
    usage();
    process.exit(cmd ? 0 : 1);
  }

  if (!loaded && !process.env.POSTGRES_PASSWORD) {
    console.error('فایل .env.local یافت نشد. از .env.local.example کپی کنید.');
    process.exit(1);
  }

  const role = args.includes('--app') ? 'app' : 'admin';
  const pool = createPool(role);

  try {
    switch (cmd) {
      case 'ping': {
        const r = await pool.query('SELECT current_user, current_database(), version()');
        const row = r.rows[0];
        console.log('OK');
        console.log('  user:', row.current_user);
        console.log('  database:', row.current_database);
        console.log('  role mode:', role);
        console.log('  version:', row.version.split(',')[0]);
        break;
      }

      case 'tables': {
        const { flags } = parseFlags(args.slice(1));
        const t = await pool.query(`
          SELECT c.relname AS table_name,
                 CASE WHEN c.relkind = 'v' THEN 'view' ELSE 'table' END AS kind
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relkind IN ('r','v')
          ORDER BY c.relname
        `);
        if (!flags.exact) {
          printRows(t.rows.map((r) => ({ ...r, rows: '(use --exact)' })), flags.json);
          break;
        }
        const out = [];
        for (const row of t.rows) {
          if (row.kind === 'view') {
            out.push({ ...row, row_count: null });
            continue;
          }
          const c = await pool.query(`SELECT count(*)::bigint AS n FROM ${quoteIdent(row.table_name)}`);
          out.push({ ...row, row_count: c.rows[0].n });
        }
        printRows(out, flags.json);
        break;
      }

      case 'describe': {
        const table = args[1];
        if (!table) throw new Error('نام جدول لازم است');
        const cols = await pool.query(
          `SELECT column_name, data_type, is_nullable, column_default
           FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = $1
           ORDER BY ordinal_position`,
          [table]
        );
        const pk = await pool.query(
          `SELECT a.attname AS column_name
           FROM pg_index i
           JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
           JOIN pg_class c ON c.oid = i.indrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = $1 AND i.indisprimary`,
          [table]
        );
        console.log(`Table: public.${table}`);
        console.log('Primary key:', pk.rows.map((r) => r.column_name).join(', ') || '(none)');
        printRows(cols.rows, args.includes('--json'));
        break;
      }

      case 'count': {
        const table = args[1];
        if (table) {
          const r = await pool.query(`SELECT count(*)::bigint AS count FROM ${quoteIdent(table)}`);
          console.log(`${table}: ${r.rows[0].count}`);
        } else {
          const t = await pool.query(`
            SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
          `);
          for (const { tablename } of t.rows) {
            const r = await pool.query(`SELECT count(*)::bigint AS n FROM ${quoteIdent(tablename)}`);
            console.log(`${tablename.padEnd(40)} ${r.rows[0].n}`);
          }
        }
        break;
      }

      case 'sample': {
        const table = args[1];
        const limit = Math.min(Number(args[2]) || 5, 100);
        if (!table) throw new Error('نام جدول لازم است');
        const r = await pool.query(`SELECT * FROM ${quoteIdent(table)} LIMIT $1`, [limit]);
        printRows(r.rows, args.includes('--json'));
        break;
      }

      case 'rls': {
        const table = args[1];
        const sql = table
          ? `SELECT pol.polname, pol.polcmd, pg_get_expr(pol.polqual, pol.polrelid) AS using_expr,
                    pg_get_expr(pol.polwithcheck, pol.polrelid) AS check_expr
             FROM pg_policy pol
             JOIN pg_class c ON c.oid = pol.polrelid
             JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relname = $1`
          : `SELECT c.relname AS table_name, pol.polname, pol.polcmd
             FROM pg_policy pol
             JOIN pg_class c ON c.oid = pol.polrelid
             JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public'
             ORDER BY c.relname, pol.polname`;
        const r = await pool.query(sql, table ? [table] : []);
        printRows(r.rows, args.includes('--json'));
        break;
      }

      case 'query': {
        const { flags, rest } = parseFlags(args.slice(1));
        let sql;
        if (flags.file) {
          sql = fs.readFileSync(path.resolve(flags.file), 'utf8');
        } else {
          sql = rest.join(' ').trim();
        }
        assertSafeSql(sql, flags.write);
        const r = await pool.query(sql);
        if (r.command === 'SELECT' || r.rows) {
          printRows(r.rows, flags.json);
          console.log(`(${r.rowCount ?? r.rows?.length ?? 0} rows)`);
        } else {
          console.log(r.command, r.rowCount ?? 'OK');
        }
        break;
      }

      case 'exec': {
        const { flags, rest } = parseFlags(args.slice(1));
        if (!flags.write) throw new Error('exec نیاز به --write دارد');
        const sql = rest.join(' ').trim();
        assertSafeSql(sql, true);
        const r = await pool.query(sql);
        console.log(r.command, 'rowCount:', r.rowCount ?? 0);
        break;
      }

      case 'as-user': {
        const userId = args[1];
        const userRole = args[2];
        const { flags, rest } = parseFlags(args.slice(3));
        const sql = rest.join(' ').trim();
        if (!userId || !userRole || !sql) {
          throw new Error('usage: as-user <userId> <role> "<sql>"');
        }
        assertSafeSql(sql, flags.write);
        const r = await queryWithSession(pool, { userId, role: userRole }, sql);
        printRows(r.rows, flags.json);
        console.log(`(${r.rowCount ?? r.rows?.length ?? 0} rows) [session: ${userId} / ${userRole}]`);
        break;
      }

      default:
        console.error('Unknown command:', cmd);
        usage();
        process.exit(1);
    }
  } finally {
    await pool.end();
  }
}

function quoteIdent(name) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error(`Invalid identifier: ${name}`);
  }
  return `"${name}"`;
}

main().catch((err) => {
  console.error('Error:', err.message || err);
  process.exit(1);
});
